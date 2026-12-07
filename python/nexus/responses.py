"""The envelope every answer uses, and the handlers that render errors in it.

- success: ``{"data": ...}`` or ``{"data": [...], "page": {...}}``;
- error: ``{"error": {"code", "message", "request_id"?, "details"?}}``. The status is the
  code's own (``ApiErrorCode.status``), so a client branches on ``code``.

The shared success envelopes are ``Data[XOut]`` or ``DataPage[XOut, PageOut]``.
The last-resort 500 is the edge middleware's (``nexus.api.edge``).
"""

from typing import Any, NotRequired, TypedDict

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException

from nexus.errors import ApiError, ApiErrorCode
from nexus.logging import get_logger, get_request_id

logger = get_logger(__name__)
_HTTP_CODES = {
    400: ApiErrorCode.E_INVALID_REQUEST,
    401: ApiErrorCode.E_UNAUTHENTICATED,
    403: ApiErrorCode.E_FORBIDDEN,
    404: ApiErrorCode.E_NOT_FOUND,
    405: ApiErrorCode.E_INVALID_REQUEST,
    422: ApiErrorCode.E_INVALID_REQUEST,
}


class Data[T](BaseModel):
    """``{"data": T}``: the success envelope of a typed JSON route."""

    data: T


class DataPage[T, P](BaseModel):
    """``{"data": [T], "page": P}``: the envelope of a typed page route."""

    data: list[T]
    page: P


class WireError(TypedDict):
    code: str
    message: str
    request_id: NotRequired[str]
    details: NotRequired[dict[str, Any]]


class ErrorEnvelope(TypedDict):
    error: WireError


def error_response(
    code: ApiErrorCode, message: str, details: dict[str, Any] | None = None
) -> ErrorEnvelope:
    """The error envelope, carrying the current request's id."""
    error: WireError = {"code": code.value, "message": message}
    if details is not None:
        error["details"] = details
    request_id = get_request_id()
    if request_id:
        error["request_id"] = request_id
    return {"error": error}


async def api_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, ApiError)
    logger.warning("api_error", code=exc.code.value, status=exc.status_code, message=exc.message)
    return JSONResponse(
        status_code=exc.status_code, content=error_response(exc.code, exc.message, exc.details)
    )


async def http_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, HTTPException)
    code = _HTTP_CODES.get(exc.status_code, ApiErrorCode.E_INTERNAL)
    return JSONResponse(
        status_code=exc.status_code,
        content=error_response(code, str(exc.detail) if exc.detail else "An error occurred"),
    )
