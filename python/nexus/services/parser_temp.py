"""Attempt-scoped filesystem materialization and output sizing for media parsers."""

from __future__ import annotations

import fcntl
import hashlib
import os
import re
import shutil
from collections.abc import Iterator, Mapping, Sequence
from contextlib import ExitStack, contextmanager
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from nexus.config import get_settings
from nexus.errors import ApiError, ApiErrorCode
from nexus.jobs.queue import JobExecutionContext, JobResult
from nexus.storage.client import StorageClient
from nexus.storage.errors import StorageError

_SHA256_HEX_RE = re.compile(r"[0-9a-f]{64}\Z")


class StorageObjectIntegrityError(ApiError):
    """The stored bytes are not the bytes the media source published.

    Raised before a parser opens the document so the owning attempt settles on
    the same terminal ``E_SOURCE_INTEGRITY`` outcome as the upload boundary,
    instead of retrying an object that cannot change.
    """

    def __init__(self, message: str) -> None:
        super().__init__(ApiErrorCode.E_SOURCE_INTEGRITY, message)


def require_source_sha256(value: str) -> str:
    """Return one canonical persisted SHA-256 or fail before a parser opens bytes."""
    if not _SHA256_HEX_RE.fullmatch(value):
        raise ValueError("expected source SHA-256 must be a lowercase 64-character hex digest")
    return value


@contextmanager
def _locked_directory(path: Path, lock: int) -> Iterator[None]:
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, lock)
        yield
    finally:
        os.close(fd)


@contextmanager
def parser_attempt_directory(execution_id: UUID | None = None) -> Iterator[Path]:
    """One queue execution or maintenance invocation owns one private directory."""
    root = get_settings().parser_temp_root
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    directory = root / str(execution_id or uuid4())
    with ExitStack() as owner:
        with _locked_directory(root, fcntl.LOCK_EX):
            directory.mkdir(mode=0o700)
            try:
                owner.enter_context(_locked_directory(directory, fcntl.LOCK_EX))
            except BaseException:
                directory.rmdir()
                raise
        try:
            yield directory
        finally:
            shutil.rmtree(directory)


def stream_storage_object_to_file(
    storage_client: StorageClient,
    *,
    storage_path: str,
    destination: Path,
    expected_size_bytes: int,
    expected_source_sha256: str,
) -> str:
    """Materialize exactly one persisted source object and verify its SHA-256."""
    if expected_size_bytes < 0:
        raise ValueError("expected storage object size cannot be negative")
    expected_source_sha256 = require_source_sha256(expected_source_sha256)
    digest = hashlib.sha256()
    streamed_size_bytes = 0
    try:
        with destination.open("xb") as output:
            for chunk in storage_client.stream_object(storage_path):
                streamed_size_bytes += len(chunk)
                if streamed_size_bytes > expected_size_bytes:
                    raise StorageObjectIntegrityError(
                        f"Storage object '{storage_path}' exceeds persisted byte length"
                    )
                digest.update(chunk)
                output.write(chunk)
        if streamed_size_bytes != expected_size_bytes:
            raise StorageObjectIntegrityError(
                f"Storage object '{storage_path}' is shorter than persisted byte length"
            )
        actual_source_sha256 = digest.hexdigest()
        if actual_source_sha256 != expected_source_sha256:
            raise StorageObjectIntegrityError(
                "storage object SHA-256 differs from persisted source identity"
            )
    except StorageError as exc:
        destination.unlink(missing_ok=True)
        raise StorageError(exc.message, exc.code, reason=exc.reason) from exc
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    return actual_source_sha256


def prune_job(*, payload: Mapping[str, Any], context: JobExecutionContext | None) -> JobResult:
    """Collect abandoned scratch after a worker or maintenance process dies."""
    root = Path(payload["root"])
    try:
        with _locked_directory(root, fcntl.LOCK_SH):
            candidates = list(root.iterdir())
    except FileNotFoundError:
        return {"removed_directories": 0}

    removed = 0
    for path in candidates:
        try:
            UUID(path.name)
        except ValueError:
            continue
        if path.is_symlink() or not path.is_dir():
            continue
        try:
            with _locked_directory(path, fcntl.LOCK_EX | fcntl.LOCK_NB):
                shutil.rmtree(path)
                removed += 1
        except (BlockingIOError, FileNotFoundError):
            continue
    return {"removed_directories": removed}


def utf8_byte_length(value: str) -> int:
    return len(value.encode())


def nested_utf8_byte_length(value: object) -> int:
    """Count the UTF-8 bytes of every string reachable inside one parser output."""
    if isinstance(value, str):
        return utf8_byte_length(value)
    if isinstance(value, Mapping):
        return sum(
            nested_utf8_byte_length(key) + nested_utf8_byte_length(item)
            for key, item in value.items()
        )
    if isinstance(value, Sequence):
        return sum(nested_utf8_byte_length(item) for item in value)
    return 0
