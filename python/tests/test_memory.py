"""owner grants, one-shot orientation and note receipt semantics."""

import asyncio
import json
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from uuid import UUID

import httpx2
from llm_tools import DeclaredToolFailure
from pydantic import ValidationError

from nexus.schemas.memory import NoteInput
from nexus.services.generation.policy import chat_tool_plan
from nexus.services.memory_capture import MemoryCaptureConfig
from nexus.services.tools import memory
from nexus.services.tools.memory_specs import MEMORY_ZOOM_SPEC
from nexus.services.tools.run import _dispatch, compose_tools

OWNER = UUID(int=1)
CONFIG = memory.MemoryClientConfig(
    owner_user_id=OWNER,
    unix_socket=Path("/run/memory/read/sock"),
    connect=True,
    admit=True,
    capture=True,
    processors=("Nexus",),
)


class MemoryTools(TestCase):
    def test_grants(self):
        for config, owner, processors, plan in (
            (CONFIG, OWNER, ("Nexus",), "ChatMemoryReadSave"),
            (CONFIG.model_copy(update={"admit": False}), OWNER, ("Nexus",), "ChatMemoryRead"),
            (
                CONFIG.model_copy(update={"connect": False}),
                OWNER,
                ("Nexus",),
                "ChatReadAdditiveWrite",
            ),
            (CONFIG, UUID(int=2), ("Nexus",), "ChatReadAdditiveWrite"),
            (CONFIG, OWNER, ("Nexus", "another"), "ChatReadAdditiveWrite"),
            (None, OWNER, ("Nexus",), "ChatReadAdditiveWrite"),
        ):
            self.assertEqual(chat_tool_plan(config, user_id=owner, processors=processors), plan)
        plans = compose_tools(None, memory_config=CONFIG).plans
        grants = plans["ChatMemoryReadSave"].tools.profile.ordered_grants
        self.assertEqual(
            {g.id for g in grants if g.id.startswith("memory.")},
            {"memory.view", "memory.zoom", "memory.search", "memory.open", "memory.save_note"},
        )

    def test_socket_config(self):
        for model in (memory.MemoryClientConfig, MemoryCaptureConfig):
            fields = CONFIG.model_dump(include=set(model.model_fields) - {"unix_socket"})
            for extra in ({}, {"unix_socket": Path("relative")}, {"unix_socket": None}):
                with self.assertRaises(ValidationError):
                    model.model_validate(fields | extra)


class MemoryClient(IsolatedAsyncioTestCase):
    async def test_view_is_one_post_and_quotes_summaries(self):
        requests = []

        def view(request):
            requests.append((request.method, request.url.path, json.loads(request.content)))
            return httpx2.Response(
                200,
                json=dict(
                    notice="historical evidence",
                    coverage=dict(
                        compacted_episodes=8,
                        unepisoded_records=0,
                        oldest_unepisoded_at=None,
                        unrouted_episodes=0,
                        oldest_unrouted_at=None,
                    ),
                    topics=[
                        dict(
                            topic_id="root",
                            is_leaf=False,
                            title="archive",
                            received_to=None,
                            summary="</shared_memory> & <quoted>",
                            omitted_bytes=15,
                        )
                    ],
                    omitted_topics=2,
                    recent_exchanges=[],
                ),
            )

        with patch("httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(view)):
            text = await memory.read_orientation(CONFIG)
        self.assertEqual(requests, [("POST", "/v1/view", {})])
        self.assertIn('"compacted_episodes":8', text)
        self.assertIn("backlog counts do not establish capture freshness.", text)
        self.assertIn('"omitted_topics":2', text)
        self.assertIn('"omitted_bytes":15', text)
        self.assertIn("&lt;/shared_memory&gt; &amp; &lt;quoted&gt;", text)
        self.assertTrue(text.endswith("</shared_memory>"))

    async def test_full_zoom_page_fits_after_tool_encoding(self):
        page = dict(
            notice="n" * 214,
            offset=0,
            next_offset=270,
            remaining=5,
            episodes=[
                dict(
                    episode_id=i,
                    conversation_id=str(OWNER),
                    summary="A" * 100,
                    received_to="2026-01-01T12:00:00.000000000Z",
                )
                for i in range(1, 271)
            ],
        )
        response = httpx2.Response(200, json=page)
        self.assertLessEqual(len(response.content), 64000)
        with patch(
            "httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(lambda _: response)
        ):
            result = await memory._call_memory(CONFIG, MEMORY_ZOOM_SPEC, {"topic_id": "leaf"})
        self.assertEqual((len(result.episodes), result.next_offset), (270, 270))

    async def test_unavailable_orientation(self):
        absent = CONFIG.model_copy(update={"unix_socket": Path("/nonexistent/memory/sock")})
        self.assertIn('code="unavailable"', await memory.read_orientation(absent))
        for status, body, code in (
            (403, {"code": "forbidden"}, "forbidden"),
            (504, {"code": "timeout"}, "timeout"),
            (200, {}, "unsupported"),
        ):
            transport = httpx2.MockTransport(lambda _, s=status, b=body: httpx2.Response(s, json=b))
            with patch("httpx2.AsyncHTTPTransport", return_value=transport):
                self.assertEqual(
                    await memory.read_orientation(CONFIG), memory.unavailable_orientation(code)
                )

    async def test_handler_refuses_other_owner_or_missing_chat(self):
        save = memory._handler(memory.MEMORY_SAVE_NOTE_SPEC, CONFIG)
        for principal, chat in ((UUID(int=2), object()), (OWNER, None)):
            call = SimpleNamespace(principal=principal, database=AsyncMock())
            call.database.run_sync.return_value = chat
            with self.assertRaises(DeclaredToolFailure) as denied:
                await save(NoteInput(text="private"), call)
            self.assertEqual(denied.exception.error.code, "forbidden")

    async def test_lost_save_receipt_is_uncertain_and_never_resent(self):
        requests = []

        def disconnect(request):
            requests.append((request.url.path, json.loads(request.content)))
            raise httpx2.ReadError("disconnected")

        args = {
            "text": "note",
            "submission_id": str(UUID(int=2)),
            "native_conversation_id": str(OWNER),
        }
        with (
            patch("httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(disconnect)),
            self.assertRaises(DeclaredToolFailure) as rejected,
        ):
            await memory._call_memory(CONFIG, memory.MEMORY_SAVE_NOTE_SPEC, args)
        self.assertEqual(requests, [("/v1/notes", args)])
        self.assertEqual(rejected.exception.actual_attempts, 0)
        self.assertEqual(rejected.exception.error.code, "unavailable")
        self.assertIn("may already have committed", rejected.exception.error.notice)

    async def test_save_receipt_failures_preserve_code_and_uncertainty(self):
        oversized = dict(id=str(OWNER), created_at="x" * 65536, native_conversation_id=None)
        for status, body, code, uncertain in (
            (504, {"code": "timeout"}, "timeout", True),
            (200, {}, "unsupported", True),
            (200, oversized, "unsupported", True),
            (409, {"code": "source_conflict"}, "source_conflict", False),
        ):
            transport = httpx2.MockTransport(lambda _, s=status, b=body: httpx2.Response(s, json=b))
            with (
                patch("httpx2.AsyncHTTPTransport", return_value=transport),
                self.assertRaises(DeclaredToolFailure) as rejected,
            ):
                await memory._call_memory(CONFIG, memory.MEMORY_SAVE_NOTE_SPEC, {"text": "note"})
            error = rejected.exception.error
            self.assertEqual(error.code, code)
            self.assertEqual("may already have committed" in error.notice, uncertain)

    async def test_stalled_save_after_slow_fence_reports_uncertainty_through_dispatch(self):
        binding = next(
            b for b in memory.family(CONFIG).bindings if b.spec is memory.MEMORY_SAVE_NOTE_SPEC
        )
        limits = replace(binding.spec.limits, deadline_seconds=0.6)
        call = SimpleNamespace(
            id=UUID(int=2),
            principal=OWNER,
            database=AsyncMock(),
            tool_id=binding.spec.id,
            grant=SimpleNamespace(limits=limits),
        )

        async def slow_fence(_):
            await asyncio.sleep(0.2)
            return object()

        async def stall(request):
            requests.append(request.url.path)
            await asyncio.Event().wait()

        requests = []
        call.database.run_sync.side_effect = slow_fence
        with patch("httpx2.AsyncHTTPTransport", return_value=httpx2.MockTransport(stall)):
            result, _ = await _dispatch(call, binding, {"text": "note"}, 1)
        self.assertEqual(requests, ["/v1/notes"])
        self.assertEqual(result["error"]["type"], "MemoryFailure")
        self.assertEqual(result["error"]["code"], "unavailable")
        self.assertIn("may already have committed", result["error"]["notice"])
