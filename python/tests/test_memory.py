"""Nexus memory contracts through the pinned tool encoder and MCP session."""

import json
from pathlib import Path
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import patch
from uuid import UUID

import httpx2
from llm_tools import DeclaredToolFailure, canonical_json_bytes
from llm_tools.schema import compile_schema, strict_encode
from mcp.types import CallToolResult, TextContent
from pydantic import ValidationError

from nexus.schemas import memory as schema
from nexus.services.memory_capture import MemoryCaptureConfig
from nexus.services.tools import memory
from nexus.services.tools.memory_specs import MEMORY_ZOOM_SPEC, MemoryToolFailure
from nexus.services.tools.run import compose_tools

OWNER = UUID(int=1)
CONFIG = memory.MemoryClientConfig(
    owner_user_id=OWNER,
    unix_socket=Path("/run/memory/read/sock"),
    connect=True,
    admit=True,
    capture=True,
    processors=("Nexus",),
)
REF = {"kind": "record", "store": "source_record", "id": str(OWNER)}
EVENT = {"conversation_id": str(OWNER), "native_event_id": "one"}
ORIGIN = {"provider": "agy", "machine": "air", "account": "agy-personal"}
SOURCE = dict(REF, text="{}", provenance=ORIGIN)


class MemoryTools(TestCase):
    def test_configuration_and_owner(self):
        compose_tools(None, memory_config=CONFIG)
        self.assertTrue(CONFIG.allows(OWNER, ("Nexus",)))
        self.assertFalse(CONFIG.allows(UUID(int=2), ("Nexus",)))
        self.assertFalse(CONFIG.allows(OWNER, ("another",)))
        for model in (memory.MemoryClientConfig, MemoryCaptureConfig):
            fields = CONFIG.model_dump(include=set(model.model_fields) - {"unix_socket"})
            for extra in ({}, {"unix_socket": Path("relative")}, {"unix_socket": None}):
                with self.assertRaises(ValidationError):
                    model.model_validate(fields | extra)

    def test_attachments_round_trip_through_tool_encoder(self):
        for metadata in ({}, {"byte_size": 0, "sha256": "f" * 64}):
            attributes = dict(
                reference="file",
                media_type="application/json",
                text_availability="full",
                secret_omissions=0,
                **metadata,
            )
            record = dict(SOURCE, kind="attachment", role="user", attributes=attributes)
            preview = dict(record, ref=REF, full_event=EVENT)
            for model, data in (
                (schema.SearchResult, dict(records=[preview])),
                (schema.ZoomResult, dict(record=record, full_event=EVENT)),
                (schema.OpenPage, dict(records=[record], remaining=0, cursor=None, window=None)),
            ):
                result = model.model_validate_json(json.dumps(dict(data, notice="quoted")))
                encoded = strict_encode(model, compile_schema(model), result)
                item = encoded["record"] if model is schema.ZoomResult else encoded["records"][0]
                self.assertEqual(
                    item["attributes"], dict(attributes, inherited_origin=None, nexus=None)
                )

    def test_note_provenance_and_retired_selectors(self):
        self.assertIn("memory_summary", schema.SearchInput(query="q", kinds=("summary",)).stores)
        ref = dict(REF, store="memory_summary")
        schema.OpenInput.model_validate_json(json.dumps({"identities": [ref]}))
        producers = [
            dict(kind="native", **ORIGIN),
            dict(kind="nexus", client="nexus-owner", owner_user_id=str(OWNER)),
            dict(kind="tailscale", principal="user", label="test"),
        ]
        note = dict(store="memory_log", kind="note", role="agent", text="note")
        origins = [
            *(dict(agent_submission=dict(p, submission_id=str(OWNER))) for p in producers),
            dict(synthesis=dict(generation=2, seed_start=0, seed_end=1, references=[ref])),
        ]
        attrs = dict(tool_name="memory_open", references=[ref], omitted_reference_count=0)
        records = [
            *(dict(note, id=str(UUID(int=i)), provenance=p) for i, p in enumerate(origins)),
            dict(SOURCE, kind="memory_reference", role="tool", attributes=attrs),
            dict(ref, kind="missing", error="retired"),
        ]
        result = schema.OpenPage.model_validate_json(
            json.dumps(dict(records=records, notice="", remaining=0, window=None, cursor=None))
        )
        strict_encode(schema.OpenPage, compile_schema(schema.OpenPage), result)


class MemorySession(IsolatedAsyncioTestCase):
    async def test_stopped_service(self):
        absent = CONFIG.model_copy(update={"unix_socket": Path("/nonexistent/memory/sock")})
        self.assertIn('code="unavailable"', await memory.read_orientation(absent))

    async def test_incompatible_protocol(self):
        def incompatible(request):
            result = dict(
                protocolVersion="2099-01-01",
                capabilities={},
                serverInfo=dict(name="memory", version="1"),
            )
            return httpx2.Response(
                200, json=dict(jsonrpc="2.0", id=json.loads(request.content)["id"], result=result)
            )

        with patch("httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(incompatible)):
            self.assertIn('code="unsupported"', await memory.read_orientation(CONFIG))

    async def test_stateless_json_only(self):
        request = httpx2.Request(
            "POST", "http://memory.local/", json=dict(jsonrpc="2.0", id=1, method="initialize")
        )
        reply = dict(jsonrpc="2.0", id=1, result={})
        for status, headers, body in (
            (202, {}, reply),
            (204, {}, reply),
            (200, {"mcp-session-id": "state"}, reply),
            (200, {"content-type": "text/event-stream"}, reply),
            (200, {}, dict(reply, id=2)),
        ):
            with self.assertRaises(memory._UnsupportedReply):
                await memory._check_response(
                    httpx2.Response(status, request=request, headers=headers, json=body)
                )

    async def test_save_failure_during_and_after_initialization(self):
        def respond(request):
            message = json.loads(request.content)
            methods.append(message["method"])
            if message["method"] == "initialize":
                result = dict(
                    protocolVersion=message["params"]["protocolVersion"],
                    capabilities={},
                    serverInfo=dict(name="memory", version="1"),
                )
                return httpx2.Response(
                    200, json=dict(jsonrpc="2.0", id=message["id"], result=result)
                )
            if message["method"] == "notifications/initialized":
                return httpx2.Response(status, headers=headers)
            return httpx2.Response(503)

        for status, headers, code, submitted in (
            (202, {"mcp-session-id": "state"}, "unsupported", False),
            (202, {"content-type": "text/event-stream"}, "unsupported", False),
            (403, {}, "forbidden", False),
            (429, {}, "rate_limited", False),
            (400, {}, "unsupported", False),
            (503, {}, "unavailable", False),
            (202, {}, "unavailable", True),
        ):
            methods = []
            with self.subTest(status=status, headers=headers):
                with (
                    patch("httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(respond)),
                    patch("mcp.client.streamable_http.logger.exception"),
                    self.assertRaises(DeclaredToolFailure) as rejected,
                ):
                    await memory._call_memory(
                        CONFIG, memory.MEMORY_SAVE_NOTE_SPEC, {"text": "note"}
                    )
                expected = ["initialize", "notifications/initialized"]
                if submitted:
                    expected.append("tools/call")
                self.assertEqual(methods, expected)
                self.assertEqual(rejected.exception.actual_attempts, 0)
                failure = rejected.exception.error
                assert isinstance(failure, MemoryToolFailure)
                self.assertEqual(failure.code, code)
                self.assertEqual("may already have committed" in failure.notice, submitted)

    async def test_result_limits(self):
        record = dict(SOURCE, kind="note", store="memory_log", role="agent")
        empty = schema.ZoomResult.model_validate_json(
            json.dumps(dict(notice="", record=record))
        ).model_dump(mode="json")
        room = 65_536 - len(canonical_json_bytes({"type": "Success", "value": empty}))

        async def call(spec, body):
            text = TextContent(text=json.dumps(body))
            result = CallToolResult(content=[text])
            with (
                patch.object(memory.ClientSession, "initialize"),
                patch.object(memory.ClientSession, "send_request", return_value=result),
            ):
                return await memory._call_memory(CONFIG, spec, {})

        value = await call(MEMORY_ZOOM_SPEC, dict(notice="x" * room, record=record))
        self.assertEqual(len(value.notice), room)
        for spec, body in (
            (MEMORY_ZOOM_SPEC, dict(notice="x" * (room + 1), record=record)),
            (MEMORY_ZOOM_SPEC, dict(notice='"' * 16_384)),
            (memory.MEMORY_VIEW_SPEC, dict(EMPTY.model_dump(mode="json"), admitted_through=2**53)),
        ):
            with self.assertRaises(DeclaredToolFailure) as failure:
                await call(spec, body)
            self.assertEqual(failure.exception.error, MemoryToolFailure(code="unsupported"))
            self.assertEqual(failure.exception.actual_attempts, 0)


EMPTY = schema.ViewPage(notice="", through=0, admitted_through=0, nodes=(), recent=(), cursor=None)


async def orientation(*pages):
    with patch.object(memory, "_call_memory", side_effect=pages):
        return await memory.read_orientation(CONFIG)


class Orientation(IsolatedAsyncioTestCase):
    async def test_empty_prefix_and_user_message(self):
        self.assertIn(
            "historical evidence\n\ncoverage [0,0), generation=2\n", await orientation(EMPTY)
        )
        excerpt = dict(
            **ORIGIN,
            role="user",
            first_position=1,
            part_count=1,
            event=EVENT,
            fragments=[dict(ref=REF, part=0, byte_offset=0, text="<quoted>")],
            omitted_bytes=0,
            occurred_at=None,
            received_at="2026-10-03T00:00:00Z",
        )
        data = dict(owner=[excerpt], omitted_owner_events=0, preceding=None, following=None)
        exchange = schema.Exchange.model_validate_json(json.dumps(data))
        node = schema.NavigationNode(generation=1, start=0, count=1, text="past")
        page = EMPTY.model_copy(update=dict(through=1, admitted_through=2))
        view = await orientation(
            page.model_copy(update=dict(nodes=(node,), cursor="next")),
            page.model_copy(update=dict(recent=(exchange,))),
        )
        self.assertIn('0+1|"past"\ncoverage [0,1)\n', view)
        self.assertIn("user message (agy terminal user-role, source time unknown)", view)
        self.assertIn("&lt;quoted&gt;", view)

    async def test_cursor_coverage_and_rendered_bytes(self):
        def page(start, text, cursor=None):
            node = schema.NavigationNode(generation=2, start=start, count=1, text=text)
            return schema.ViewPage(
                notice="", through=2, admitted_through=2, nodes=(node,), recent=(), cursor=cursor
            )

        first = page(0, "é" * 30_000, "next")
        self.assertIn('code="unsupported"', await orientation(first, page(1, "", "next")))
        self.assertIn(
            'code="unsupported"',
            await orientation(first.model_copy(update={"admitted_through": 1})),
        )
        text = "&" * 12_000
        view = await orientation(first, page(1, text))
        self.assertIn("generation=2", view)
        text += "x" * (128_000 - len(view.encode()))
        self.assertEqual(len((await orientation(first, page(1, text))).encode()), 128_000)
        self.assertIn('code="unsupported"', await orientation(first, page(1, text + "x")))
