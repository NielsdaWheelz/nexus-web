"""Frozen turn projection and ingest receipts."""

import json
import os
import sqlite3
import subprocess
import tempfile
import time
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase, skipUnless
from unittest.mock import AsyncMock
from uuid import UUID

import httpx2
from llm_tools import DeclaredToolFailure, validate_tool_input
from llm_tools.schema import strict_encode

from nexus.db.models import MemoryExport
from nexus.schemas.memory import canonical_json
from nexus.services.memory_capture import _events, _publish
from nexus.services.tools import memory

OWNER, CAPTURE, RUN, QUESTION, ANSWER = (UUID(int=i) for i in range(1, 6))
START, END = "2026-01-01T00:00:00+00:00", "2026-01-01T00:01:00+00:00"
ATTACHMENT = canonical_json(dict(resource_ref=f"media:{RUN}", field=None, locator=None, quote=None))
CITATION = canonical_json(dict(kind="url", url="https://example.org/"))


def export(citations=1):
    payload = dict(
        contract_revision="nexus-turn-capture-v2",
        capture_id=str(CAPTURE),
        owner_user_id=str(OWNER),
        run_id=str(RUN),
        export_seq="3",
        retry_of_run_id=None,
        question=dict(message_id=str(QUESTION), message_seq="7", created_at=START, text="why?"),
        answer=dict(message_id=str(ANSWER), message_seq="8", created_at=START, text="because"),
        settlement=dict(
            status="complete", completed_at=END, error_code=None, publication_warning_code=None
        ),
        attachments=[dict(ordinal=1, snapshot_json=ATTACHMENT)],
        citations=[dict(ordinal=i, snapshot_json=CITATION) for i in range(1, citations + 1)],
    )
    return MemoryExport(
        owner_user_id=OWNER,
        capture_id=CAPTURE,
        run_id=RUN,
        export_seq=3,
        payload=payload,
        payload_sha256=sha256(canonical_json(payload).encode()).hexdigest(),
    )


def publish(row, respond):
    with httpx2.Client(
        base_url="http://memory.local", transport=httpx2.MockTransport(respond)
    ) as http:
        return _publish(http, row)


class Publisher(TestCase):
    def test_four_event_turn(self):
        row = export()
        events = list(_events(row))
        self.assertEqual(
            [(e["event_id"], e["role"], e["kind"], e["occurred_at"], e["text"]) for e in events],
            [
                (f"run:{RUN}:question", "owner", "text", START, "why?"),
                (f"run:{RUN}:attachment:1", "owner", "attachment", None, ATTACHMENT),
                (f"run:{RUN}:answer", "assistant", "text", END, "because"),
                (f"run:{RUN}:citation:1", "assistant", "attachment", None, CITATION),
            ],
        )
        for event, message in zip(events, (QUESTION, QUESTION, ANSWER, ANSWER), strict=True):
            attrs = event["attributes"]
            self.assertNotIn("secret_omissions", attrs)
            source = attrs["nexus"]
            self.assertEqual(source["message_id"], str(message))
            self.assertEqual(
                (source["event_count"], source["envelope_sha256"]), (4, row.payload_sha256)
            )
            if event["kind"] == "attachment":
                self.assertEqual(attrs["reference"], f"nexus:{OWNER}:{event['event_id']}")

    def test_batch_boundary(self):
        sizes = []

        def acknowledge(request):
            body = json.loads(request.content)
            self.assertEqual((request.method, request.url.path), ("POST", "/v1/ingest"))
            events = body.pop("events")
            self.assertEqual(
                body,
                {
                    "stream": f"nexus/{OWNER}",
                    "conversation": {"provider": "nexus", "native_id": str(OWNER)},
                    "projection_version": 1,
                },
            )
            sizes.append(len(events))
            self.assertEqual({e["attributes"]["nexus"]["event_count"] for e in events}, {66})
            return httpx2.Response(
                200,
                json={"events": [dict(event_id=e["event_id"], parts=1) for e in reversed(events)]},
            )

        self.assertIsNone(publish(export(63), acknowledge))
        self.assertEqual(sizes, [64, 2])

    def test_receipt_must_acknowledge_each_event_once(self):
        row = export()
        ok = [dict(event_id=e["event_id"], parts=1) for e in _events(row)]
        for events in (ok[:-1], ok + [ok[0]], [ok[1], *ok[1:]], [dict(ok[0], parts=0), *ok[1:]]):
            with self.assertRaises(ValueError):
                publish(row, lambda _, events=events: httpx2.Response(200, json={"events": events}))

    def test_domain_rejections_park_transient_failures_retry(self):
        for status, code in (
            (403, "forbidden"),
            (409, "source_conflict"),
            (413, "event_too_large"),
            (422, "invalid_input"),
        ):
            self.assertEqual(
                publish(export(), lambda _, status=status: httpx2.Response(status)), code
            )
        with self.assertRaises(httpx2.HTTPStatusError):
            publish(export(), lambda _: httpx2.Response(503))


GO_MEMORY = Path(__file__).resolve().parents[3] / "memory"


@skipUnless((GO_MEMORY / "cmd/memory/main.go").exists(), "requires sibling memory checkout")
class GoMemory(IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir="/tmp")
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        os.chown(root, -1, os.getgid())  # macOS inherits the group of /tmp
        replacements = {}
        for source, prefix in (
            (GO_MEMORY / "cmd/memory/main.go", "/var/lib/memory"),
            (GO_MEMORY / "internal/httpapi/serve.go", "/run/memory"),
        ):
            original = source.read_text()
            self.assertIn(prefix, original)
            relocated = root / source.name
            relocated.write_text(original.replace(prefix, str(root)))
            replacements[str(source)] = str(relocated)
        overlay = root / "overlay.json"
        overlay.write_text(json.dumps({"Replace": replacements}))
        binary = root / "memory"
        subprocess.run(
            [
                "go",
                "build",
                "-mod=readonly",
                "-buildvcs=false",
                "-overlay",
                overlay,
                "-o",
                binary,
                "./cmd/memory",
            ],
            cwd=GO_MEMORY,
            check=True,
        )
        self.assertFalse(
            b"/var/lib/memory" in binary.read_bytes(), "production path in test binary"
        )
        for name in ("jarvis", "nexus-read", "nexus-ingest", "skid-ingest"):
            (root / name).mkdir()
            (root / name).chmod(0o2750)
        server = subprocess.Popen([binary, "serve"], env={"MEMORY_NEXUS_OWNER_USER_ID": str(OWNER)})
        self.addCleanup(server.wait, timeout=10)
        self.addCleanup(server.terminate)
        deadline = time.monotonic() + 5
        while not (root / "skid-ingest/sock").is_socket():
            self.assertIsNone(server.poll())
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.01)
        self.root = root

    async def test_turn_to_orientation_and_tools(self):
        config = memory.MemoryClientConfig(
            owner_user_id=OWNER,
            unix_socket=self.root / "nexus-read/sock",
            connect=True,
            admit=True,
            capture=True,
            processors=("nexus",),
        )
        bindings = {b.spec.id: b for b in memory.family(config).bindings}
        call = SimpleNamespace(id=RUN, principal=OWNER, database=AsyncMock(), deadline=None)

        async def invoke(name, **args):
            binding = bindings["memory." + name]
            value = validate_tool_input(binding, args)
            result = await binding.execute.handler(value, call)
            return strict_encode(binding.spec.success_type, binding.spec.success_schema, result)

        with httpx2.Client(
            base_url="http://memory.local",
            transport=httpx2.HTTPTransport(uds=str(self.root / "nexus-ingest/sock")),
        ) as http:
            self.assertIsNone(_publish(http, export()))
            self.assertIsNone(_publish(http, export()))

        view = await invoke("view")
        self.assertEqual(view["coverage"]["unepisoded_records"], 4)
        (exchange,) = view["recent_exchanges"]
        self.assertEqual(exchange["native_id"], str(OWNER))
        anchor = exchange["anchor"]["event_ref"]
        search = await invoke(
            "search",
            sql="SELECT id, sequence, native_parent_id FROM record WHERE role='owner' AND kind='text'",
        )
        self.assertEqual(search["rows"], [[anchor, 0, None]])
        selectors = dict(ids=None, event=None, episode_id=None, around=None, offset=0)
        opened = await invoke("open", **(selectors | {"event": anchor}))
        self.assertEqual(opened["records"][0]["attributes"]["nexus"]["run_id"], str(RUN))
        nearby = await invoke("open", **(selectors | {"around": anchor}))
        self.assertEqual(nearby["window"]["following"][0]["text"], "because")

        # compaction is separate from ingest. seed its two outputs in the temporary archive.
        with closing(sqlite3.connect(self.root / "memory.db")) as db, db:
            db.execute(
                "INSERT INTO episode SELECT 1,conversation_id,0,3,'dialogue',received_at FROM record WHERE id=?",
                (anchor,),
            )
            db.execute("UPDATE conversation SET episoded_through=3")
            db.execute(
                "INSERT INTO topic(id,title,summary) VALUES (?, 'questions', 'why?')",
                (str(CAPTURE),),
            )
            db.execute(
                "INSERT INTO topic_episode(topic_id,episode_id) VALUES (?,1)", (str(CAPTURE),)
            )
        orientation = await memory.read_orientation(config)
        self.assertIn("questions", orientation)
        self.assertIn("because", orientation)
        leaf = await invoke("zoom", topic_id=str(CAPTURE), episode_id=None, offset=0)
        episode = leaf["episodes"][0]["episode_id"]
        zoom = await invoke("zoom", topic_id=None, episode_id=episode, offset=0)
        self.assertEqual(zoom["events"][0]["event_ref"], anchor)
        originals = await invoke("open", **(selectors | {"episode_id": episode}))
        self.assertEqual(
            [r["text"] for r in originals["records"]], ["why?", ATTACHMENT, "because", CITATION]
        )

        receipt = await invoke("save_note", text="conclusion")
        self.assertEqual(receipt, await invoke("save_note", text="conclusion"))
        self.assertEqual(receipt["native_conversation_id"], str(OWNER))
        note = await invoke("open", **(selectors | {"ids": [receipt["id"]]}))
        self.assertEqual(note["records"][0]["native_event_id"], str(RUN))
        with self.assertRaises(DeclaredToolFailure) as conflict:
            await invoke("save_note", text="changed")
        self.assertEqual(conflict.exception.error.code, "source_conflict")
