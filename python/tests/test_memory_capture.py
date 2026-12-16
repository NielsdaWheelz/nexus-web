"""Frozen turn projection and ingest receipts."""

import json
from hashlib import sha256
from unittest import TestCase
from uuid import UUID

import httpx2

from nexus.db.models import MemoryExport
from nexus.schemas.memory import canonical_json
from nexus.services.memory_capture import _events, _publish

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
            self.assertEqual(body["stream"], f"nexus/{OWNER}")
            self.assertEqual(body["conversation"]["native_id"], str(OWNER))
            events = body["events"]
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
