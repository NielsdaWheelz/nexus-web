"""The chat job: run the run's one generation, stream it, publish it. Nothing replays.

An attempt that finds its run's generation already started knows an earlier attempt
died, and ends the run ``interrupted`` (``cancelled`` when a stop was asked). Streamed
frames commit on a worker thread, each in its own session, so a slow write stalls
neither the generation's loop (its stop poll, claim check and deadline) nor the
model's event stream. Closing the stream joins its writer and in-flight database
call before the attempt exits.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any, cast
from uuid import UUID, uuid4

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from nexus.config import get_settings
from nexus.db.models import AgyChatTurn, AgySessionBinding
from nexus.db.retries import retry_serializable
from nexus.jobs.queue import JobExecutionContext, JobRow, finish_job, reschedule_running_job
from nexus.logging import get_logger, set_flow_id
from nexus.schemas.chat import ChatRunAssistantTextDeltaEventPayload
from nexus.services.chat import agy, citations, events, reads
from nexus.services.chat import context as chat_context
from nexus.services.generation.contract import (
    Cancelled,
    Event,
    Failed,
    GenerationIntent,
    Owner,
    Succeeded,
    Terminal,
    TextDelta,
    Tools,
)
from nexus.services.generation.contract import text as text_output
from nexus.services.generation.ledger import generation_exists
from nexus.services.generation.policy import MEMORY_PLANS, chat_tool_plan
from nexus.services.generation.run import generate
from nexus.services.generation.runtime import Runtime, run_generation_job

logger = get_logger(__name__)

FLUSH_SECONDS = 0.033
FLUSH_CHARS = 512
FLUSH_BYTES = 2048


def run_job(*, payload: Mapping[str, Any], context: JobExecutionContext) -> None:
    """The ``chat_run`` job; a defect escapes into the queue's retry."""
    run_id = payload["run_id"]

    async def work(db: Session, runtime: Runtime) -> None:
        set_flow_id(run_id)
        try:
            await _execute(db, UUID(run_id), context, runtime)
        except Exception as error:
            db.rollback()
            logger.error(
                "chat_run.attempt_failed",
                run_id=run_id,
                job_id=str(context.job_id),
                error_type=type(error).__name__,
            )
            raise
        finally:
            set_flow_id(None)

    run_generation_job("chat_run", context, work)


def on_dead_letter(db: Session, job: JobRow) -> None:
    """A dead job ends its run: ``cancelled`` if asked, else ``interrupted``."""

    run_id = UUID(str(job.payload["run_id"]))
    # Worker settlement already holds generation → account → run → job.
    run = events.lock_run(db, run_id)
    if run is not None:
        events.finalize_dead(db, run)
    logger.warning(
        "chat_run_dead_lettered",
        run_id=str(run_id),
        job_id=str(job.id),
        attempts=job.attempts,
        error_code=job.error_code,
    )


async def _execute(
    db: Session, run_id: UUID, context: JobExecutionContext, runtime: Runtime
) -> None:
    # Before the generation: one locked transaction decides whether it runs at all.
    run = events.lock_run(db, run_id)
    if run is None or run.status in events.TERMINAL:
        finish_job(db, context=context, result=None)
        db.commit()
        return
    events.fence(db, context)
    attempt = db.get(AgyChatTurn, run_id)
    if (attempt is None or attempt.state != "prepared") and generation_exists(
        db, kind="chat_run", id=run_id
    ):
        # An earlier attempt died after starting it; this attempt's start closed it.
        events.finalize_dead(db, run)
        finish_job(db, context=context, result=None)
        db.commit()
        return
    if run.cancel_requested_at is not None:
        events.finalize(db, run, status="cancelled", content="")
        finish_job(db, context=context, result=None)
        db.commit()
        return
    if attempt is not None and get_settings().antigravity_chat_owner != run.owner_user_id:
        events.finalize(db, run, status="error", content="", error_code="runtime_unavailable")
        finish_job(db, context=context, result=None)
        db.commit()
        return
    if attempt is not None and (not agy.attached(attempt) or agy.blocked(db, run.owner_user_id)):
        run.status = "queued"
        # A foreground SSE read wakes this exact pending job.
        reschedule_running_job(db, context=context, at=datetime.max.replace(tzinfo=UTC))
        db.commit()
        return
    run.status = "running"
    run.started_at = run.started_at or func.now()
    spec = reads.spec(run)
    budget = spec.context_budget_tokens
    assert budget is not None, "chat admission requires a context budget"
    owner = Owner("chat_run", run_id, run.owner_user_id, context)
    db.commit()

    orientation = None
    if spec.tool_plan in MEMORY_PLANS and attempt is None:
        from nexus.services.tools.memory import read_orientation, unavailable_orientation

        orientation = unavailable_orientation("unavailable")
        row = (await runtime.catalog.read(viewer_id=owner.user_id)).rows.get(spec.selection)
        config = runtime.tools.memory_config
        if (
            row is not None
            and config is not None
            and spec.tool_plan
            == chat_tool_plan(
                config,
                user_id=owner.user_id,
                processors=row.presentation.processor_chain.processors,
            )
        ):
            orientation = await read_orientation(config)

    # Permission, current publication, source words and the attached retrieval rows share
    # one snapshot. The provider call below begins only after this transaction commits.
    intent = retry_serializable(
        db,
        "prepare_chat_run",
        lambda: _prepare(db, run_id, context, budget, orientation),
    )
    if intent is None:
        return

    def write(chunk: str) -> None:
        frame = ChatRunAssistantTextDeltaEventPayload(text=chunk)
        events.append_live(runtime.session_factory, run_id, frame, context)

    streamed = _Text(write)

    async def on_event(event: Event) -> None:
        if isinstance(event, TextDelta):
            streamed.add(event.text)
        else:
            await streamed.flush()  # text before a tool call lands before the call's frames

    try:
        terminal = await generate(
            runtime,
            owner=owner,
            operation="chat",
            selection=spec.selection,
            intent=intent,
            decode=text_output,
            tools=Tools(
                cast(str, spec.tool_plan),  # admission always freezes a plan
                frozenset(spec.tool_scope),
            ),
            on_event=on_event,
            stop=lambda session: events.cancel_requested(session, run_id),
        )
        await streamed.flush()
    finally:
        await streamed.close()

    degraded = retry_serializable(
        db, "chat_run.publish", lambda: _publish(db, run_id, context, terminal)
    )
    if degraded is not None:
        support_id, detail = degraded
        logger.warning(
            "chat_citations_degraded",
            chat_run_id=str(run_id),
            support_id=support_id,
            detail=detail,
        )


def _prepare(
    db: Session,
    run_id: UUID,
    context: JobExecutionContext,
    budget: int,
    orientation: str | None,
) -> GenerationIntent | None:
    run = events.lock_run(db, run_id)
    if run is None or run.status in events.TERMINAL:
        finish_job(db, context=context, result=None)
        return None
    events.fence(db, context)
    if run.cancel_requested_at is not None:
        events.finalize(db, run, status="cancelled", content="")
        finish_job(db, context=context, result=None)
        return None
    try:
        assembly = chat_context.assemble(
            db,
            run=run,
            context_budget=budget,
            orientation=orientation,
            interactive=agy.selected(run),
        )
    except chat_context.ContextTooLarge:
        events.finalize(db, run, status="error", content="", error_code="context_too_large")
        finish_job(db, context=context, result=None)
        return None
    citations.persist_attached(db, run, assembly.attached)
    return assembly.intent


def _publish(
    db: Session,
    run_id: UUID,
    context: JobExecutionContext,
    terminal: Terminal[str],
) -> tuple[str, str] | None:
    """Commit the terminal answer and this execution's queue receipt together."""
    run = events.lock_run(db, run_id)
    if run is None:  # the completed turn may already have been deleted
        return None
    events.fence(db, context)
    attempt = db.get(AgyChatTurn, run.id)
    if attempt is not None:
        evidence = db.execute(
            text("SELECT terminal->'evidence' FROM llm_calls WHERE id=:id"),
            {"id": terminal.generation_id},
        ).scalar_one()
        attempt.stop_reason = (evidence or {}).get("stop_reason")
        attempt.state = (
            "unknown"
            if isinstance(terminal, Failed) and terminal.code == "uncertain_effect"
            else "settled"
        )
        if attempt.binding_id is not None:
            binding = db.get_one(AgySessionBinding, attempt.binding_id)
            if binding.retired_at is not None:
                attempt.state = "unknown"
                terminal = Failed(
                    terminal.generation_id,
                    "uncertain_effect",
                    "The native session retired",
                    "",
                    None,
                )
    degradation: tuple[str, str] | None = None
    # A stop that lands after the model finished does not discard its answer.
    if isinstance(terminal, Cancelled):
        content = citations.unpublished(terminal.partial_text)
        events.finalize(db, run, status="cancelled", content=content)
    elif isinstance(terminal, Succeeded):
        published = citations.publish(db, run, terminal.value)
        degraded = published if isinstance(published, citations.Degraded) else None
        support_id = uuid4().hex[:12] if degraded is not None else None
        events.finalize(
            db,
            run,
            status="complete",
            content=published.content,
            support_id=support_id,
            warning="CitationsUnavailable" if support_id else None,
        )
        if support_id is not None and degraded is not None:
            degradation = support_id, degraded.detail
    else:
        events.finalize(
            db,
            run,
            status="error",
            content=citations.unpublished(terminal.partial_text),
            error_code="connection_uncertain"
            if attempt is not None and attempt.state == "unknown"
            else terminal.code,
            support_id=terminal.generation_id.hex[:12],
        )
    finish_job(db, context=context, result=None)
    return degradation


class _Text:
    """Streamed text to durable frames of at most 512 chars and 2048 bytes, in order.

    ``add`` never waits on the database: the model's event stream runs on a finite
    buffer, so a frame write that stalls must not stall it. Sealed frames queue in
    memory and one writer task commits them in order on a worker thread, gathering
    what arrives within 33 ms. ``flush`` returns once every frame is written; a failed
    write surfaces on the next add or flush.
    """

    def __init__(self, write: Callable[[str], None]) -> None:
        self._write = write
        self._frames: list[str] = []
        self._buffer = ""
        self._bytes = 0
        self._lock = asyncio.Lock()
        self._wake = asyncio.Event()
        self._writer: asyncio.Task[None] | None = None
        self._failure: Exception | None = None

    def add(self, chunk: str) -> None:
        self._raise_failure()
        for char in chunk:
            width = len(char.encode())
            if len(self._buffer) == FLUSH_CHARS or self._bytes + width > FLUSH_BYTES:
                self._seal()
            self._buffer += char
            self._bytes += width
        if self._writer is None:
            self._writer = asyncio.create_task(self._run())
        self._wake.set()

    async def flush(self) -> None:
        self._seal()
        await self._drain()
        self._raise_failure()

    async def close(self) -> None:
        """Join the writer; callers flush the frames they want to publish first."""
        if self._writer is not None:
            self._writer.cancel()
            try:
                await self._writer
            except asyncio.CancelledError:
                pass

    def _seal(self) -> None:
        if self._buffer:
            self._frames.append(self._buffer)
            self._buffer, self._bytes = "", 0

    async def _drain(self) -> None:
        async with self._lock:
            while self._frames and self._failure is None:
                frame = self._frames.pop(0)
                write = asyncio.create_task(asyncio.to_thread(self._write, frame))
                try:
                    await asyncio.shield(write)
                except asyncio.CancelledError:
                    # Cancelling the await does not stop its database thread.
                    # Join it without replacing the caller's cancellation.
                    await asyncio.gather(write, return_exceptions=True)
                    raise
                except Exception as error:  # justify-ignore-error: raised by the next add or flush
                    self._failure = error

    async def _run(self) -> None:
        while self._failure is None:
            await self._wake.wait()
            self._wake.clear()
            await asyncio.sleep(FLUSH_SECONDS)
            self._seal()
            await self._drain()

    def _raise_failure(self) -> None:
        if self._failure is not None:
            raise RuntimeError("a streamed chat frame failed to commit") from self._failure
