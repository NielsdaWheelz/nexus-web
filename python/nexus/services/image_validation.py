"""SSRF-safe image fetch and decode, shared by the image proxy and plate ingestion."""

from __future__ import annotations

import hashlib
import io
import warnings
from contextlib import closing
from dataclasses import dataclass

from PIL import Image

from nexus.errors import ApiError, ApiErrorCode
from nexus.logging import get_logger
from nexus.services.net.http_retry import RETRYABLE_STATUSES, retry_at
from nexus.services.net.safe_fetch import SafeFetchFailed, safe_stream

logger = get_logger(__name__)

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_DIMENSION = 4096
MAX_AUTHORED_IMAGE_BYTES = 3 * 1024 * 1024
MAX_AUTHORED_IMAGE_DIMENSION = 4096
MAX_AUTHORED_IMAGE_PIXELS = 12_000_000
HTTP_TIMEOUT = 10.0

_ALLOWED_PORTS = frozenset({80, 443})
_REJECTED_CONTENT_TYPES = frozenset(
    {
        "text/html",
        "text/plain",
        "text/xml",
        "application/json",
        "application/javascript",
        "image/svg+xml",
    }
)
_REJECTED_MAGIC_PREFIXES = (b"<svg", b"<?xml", b"<html", b"<script", b"<!doctype")
_FORMAT_CONTENT_TYPES = {
    "png": "image/png",
    "jpeg": "image/jpeg",
    "jpg": "image/jpeg",
    "gif": "image/gif",
    "webp": "image/webp",
    "bmp": "image/bmp",
    "ico": "image/x-icon",
}

Image.MAX_IMAGE_PIXELS = max(MAX_IMAGE_DIMENSION, MAX_AUTHORED_IMAGE_DIMENSION) ** 2
warnings.filterwarnings("error", category=Image.DecompressionBombWarning)


@dataclass(frozen=True, slots=True)
class ValidatedImage:
    data: bytes
    content_type: str
    width: int
    height: int

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.data).hexdigest()


def fetch_validated_image(url: str) -> ValidatedImage:
    """Fetch one external image behind the SSRF boundary and decode it.

    The port allowlist is part of the per-hop policy, so a redirect can no more
    reach an unusual port than the requested URL can.
    """
    body = bytearray()
    try:
        headers = safe_stream(
            url,
            max_bytes=MAX_IMAGE_BYTES,
            timeout_s=HTTP_TIMEOUT,
            sink=body.extend,
            headers={"Accept": "image/*,*/*;q=0.8"},
            max_redirects=1,
            allowed_ports=_ALLOWED_PORTS,
        )
    except SafeFetchFailed as exc:
        raise _image_error(exc) from exc
    return validate_image(bytes(body), headers.content_type)


def validate_image(data: bytes, media_type: str) -> ValidatedImage:
    if media_type in _REJECTED_CONTENT_TYPES:
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, f"Invalid content type: {media_type}")
    _reject_markup(data)
    content_type, width, height = _decode_image(data, media_type)
    return ValidatedImage(data=data, content_type=content_type, width=width, height=height)


def _reject_markup(data: bytes) -> None:
    """Defense in depth against SVG/XML/HTML served with an image content type."""
    if len(data) < 10:
        return
    stripped = data[:512].lstrip(b" \t\n\r").lower()
    if stripped.startswith(_REJECTED_MAGIC_PREFIXES):
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, "Content is not a valid image")


def _decode_image(data: bytes, upstream_content_type: str) -> tuple[str, int, int]:
    """Decode with Pillow under the dimension and decompression-bomb limits."""
    try:
        # Read metadata before verify() invalidates the decoder; reopening would
        # briefly hold two native decoders for the same image.
        with io.BytesIO(data) as body, closing(Image.open(body)) as img:
            width, height = img.size
            img_format = (img.format or "").lower()
            img.verify()
        if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
            raise ApiError(
                ApiErrorCode.E_IMAGE_TOO_LARGE,
                f"Image dimensions exceed limit: {width}x{height}",
            )
    except (Image.DecompressionBombWarning, Image.DecompressionBombError) as exc:
        raise ApiError(ApiErrorCode.E_IMAGE_TOO_LARGE, "Image exceeds dimension limits") from exc
    except ApiError:
        raise
    except (OSError, SyntaxError) as exc:
        logger.warning("image_decode_failed", error=str(exc))
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, "Content is not a valid image") from exc

    if upstream_content_type.startswith("image/") and upstream_content_type != "image/svg+xml":
        return upstream_content_type, width, height
    return _FORMAT_CONTENT_TYPES.get(img_format, "application/octet-stream"), width, height


def _image_error(exc: SafeFetchFailed) -> ApiError:
    if exc.reason == "Blocked":
        return ApiError(ApiErrorCode.E_SSRF_BLOCKED, "Request blocked for security reasons")
    if exc.reason == "TooLarge":
        return ApiError(
            ApiErrorCode.E_IMAGE_TOO_LARGE,
            f"Image exceeds maximum size of {MAX_IMAGE_BYTES // (1024 * 1024)} MB",
        )
    if exc.reason == "Timeout":
        return ApiError(ApiErrorCode.E_INGEST_TIMEOUT, "Image fetch timed out")
    if exc.reason in ("Gone", "Denied", "Type") or (
        exc.reason == "Status" and exc.status not in RETRYABLE_STATUSES
    ):
        return ApiError(ApiErrorCode.E_INVALID_REQUEST, "Image is unavailable")
    return ApiError(
        ApiErrorCode.E_IMAGE_FETCH_FAILED,
        f"Failed to fetch image: {exc.message}",
        retry_at=retry_at(exc.retry_after),
    )


AUTHORED_IMAGE_FORMATS = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}


def validate_authored_image(data: bytes, mime: str | None) -> ValidatedImage:
    """Inspect a complete still raster; keep the original encoding and display orientation."""
    if len(data) > MAX_AUTHORED_IMAGE_BYTES:
        raise ApiError(ApiErrorCode.E_IMAGE_TOO_LARGE, "Image exceeds byte limit")
    if mime is not None and mime not in AUTHORED_IMAGE_FORMATS.values():
        raise ApiError(
            ApiErrorCode.E_IMAGE_FORMAT_UNSUPPORTED, "Expected a still PNG, JPEG or WebP"
        )
    try:
        with Image.open(io.BytesIO(data)) as image:
            detected = AUTHORED_IMAGE_FORMATS.get(image.format or "")
            if (
                detected is None
                or (mime is not None and detected != mime)
                or getattr(image, "n_frames", 1) != 1
            ):
                raise ApiError(ApiErrorCode.E_IMAGE_FORMAT_UNSUPPORTED, "Unsupported image format")
            width, height = image.size
            if not (
                1 <= width <= MAX_AUTHORED_IMAGE_DIMENSION
                and 1 <= height <= MAX_AUTHORED_IMAGE_DIMENSION
                and width * height <= MAX_AUTHORED_IMAGE_PIXELS
            ):
                raise ApiError(ApiErrorCode.E_IMAGE_TOO_LARGE, "Image exceeds dimension limit")
            # Pillow stops its PNG checksum pass before IEND, and presents a single-frame
            # animated WebP as still. Check those two container facts before accepting bytes.
            if detected == "image/png" and not data.endswith(b"\x00\x00\x00\x00IEND\xaeB\x60\x82"):
                raise ApiError(ApiErrorCode.E_IMAGE_INVALID, "Incomplete PNG end")
            if image.get_format_mimetype() == "image/apng" or (
                detected == "image/webp" and data[12:16] == b"VP8X" and data[20] & 2
            ):
                raise ApiError(ApiErrorCode.E_IMAGE_FORMAT_UNSUPPORTED, "Animated image")
            image.verify()
        # verify checks PNG framing and CRCs. A full decode also rejects truncated JPEGs.
        with Image.open(io.BytesIO(data)) as image:
            image.load()
            if image.getexif().get(274) in (5, 6, 7, 8):
                width, height = height, width
    except (Image.DecompressionBombWarning, Image.DecompressionBombError) as exc:
        raise ApiError(ApiErrorCode.E_IMAGE_TOO_LARGE, "Image exceeds dimension limit") from exc
    except (OSError, ValueError, SyntaxError, EOFError) as exc:
        raise ApiError(ApiErrorCode.E_IMAGE_INVALID, "Malformed image") from exc
    return ValidatedImage(data=data, content_type=detected, width=width, height=height)
