"""Wait for the same one-shot native process on the caller's execution context."""

import asyncio
import subprocess
from collections.abc import Callable
from typing import BinaryIO

from anyio import CancelScope
from sqlalchemy.engine import AdaptedConnection
from sqlalchemy.orm import Session

type ProcessInput = bytes | BinaryIO | None
type RunProcess = Callable[
    [list[str], ProcessInput, dict[str, str] | None], subprocess.CompletedProcess[bytes]
]


def run_sync(
    args: list[str], source: ProcessInput, env: dict[str, str] | None
) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(
        args,
        input=source if isinstance(source, bytes) else None,
        stdin=None if isinstance(source, bytes) else source,
        capture_output=True,
        env=env,
        timeout=30,
        check=False,
    )


def session_runner(db: Session) -> RunProcess:
    if not db.get_bind().dialect.is_async:
        return run_sync

    def run(
        args: list[str], source: ProcessInput, env: dict[str, str] | None
    ) -> subprocess.CompletedProcess[bytes]:
        connection = db.connection().connection.dbapi_connection
        assert isinstance(connection, AdaptedConnection)
        return connection.run_async(lambda _: _run_async(args, source, env))

    return run


async def _run_async(
    args: list[str], source: ProcessInput, env: dict[str, str] | None
) -> subprocess.CompletedProcess[bytes]:
    # Acquire the child before the next cancellation point; only its pipe wait
    # leaves this thread. Popen owns the pipes and the final reap on every exit.
    await asyncio.sleep(0)
    child = subprocess.Popen(
        args,
        stdin=subprocess.PIPE if isinstance(source, bytes) else source,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
    )

    def communicate() -> tuple[bytes, bytes]:
        with child:
            try:
                return child.communicate(source if isinstance(source, bytes) else None, timeout=30)
            except BaseException:
                child.kill()
                raise

    try:
        owner = asyncio.get_running_loop().run_in_executor(None, communicate)
    except BaseException:
        with child:
            child.kill()
        raise
    budget = asyncio.timeout(30)  # includes waiting for the executor
    try:
        async with budget:
            stdout, stderr = await asyncio.shield(owner)
    except (asyncio.CancelledError, TimeoutError) as interrupted:
        child.kill()
        with CancelScope(shield=True):
            while not owner.done():
                try:
                    await asyncio.shield(owner)
                except asyncio.CancelledError:
                    continue
                except Exception:
                    break
        if not owner.cancelled() and (error := owner.exception()) is not None:
            interrupted.add_note(f"Native process also failed: {error}")
        if budget.expired() and isinstance(interrupted, TimeoutError):
            raise subprocess.TimeoutExpired(args, 30) from interrupted
        raise
    return subprocess.CompletedProcess(args, child.returncode, stdout, stderr)
