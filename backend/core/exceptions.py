"""API exceptions and the shared DRF exception handler."""
from __future__ import annotations

import logging

from django.core.exceptions import RequestDataTooBig
from django.http import Http404, JsonResponse
from rest_framework.exceptions import (
    APIException,
    MethodNotAllowed,
    NotFound,
    ParseError,
    PermissionDenied,
    UnsupportedMediaType,
)
from rest_framework.views import exception_handler as drf_exception_handler

from core.responses import respond

logger = logging.getLogger(__name__)


class ApiError(Exception):
    def __init__(self, status: int, message: str, data=None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.data = data


def fail(status: int, message: str, data=None) -> None:
    raise ApiError(status, message, data)


def _allowed_header(context) -> str | None:
    view = context.get("view")
    if view is None:
        return None
    allowed = []
    for method in ("get", "post", "put", "delete", "patch"):
        if hasattr(view, method):
            allowed.append(method.upper())
            if method == "get":
                allowed.append("HEAD")
    allowed.append("OPTIONS")
    return ", ".join(allowed)


def api_exception_handler(exc, context):
    if isinstance(exc, ApiError):
        return respond(exc.status, exc.message, exc.data)

    if isinstance(exc, RequestDataTooBig):
        return respond(413, "Request body is too large.")
    if isinstance(exc, ParseError):
        return respond(400, "Malformed JSON.")
    if isinstance(exc, UnsupportedMediaType):
        return respond(415, "Unsupported media type.")
    if isinstance(exc, MethodNotAllowed):
        allowed = _allowed_header(context)
        return respond(405, "Method not allowed.", headers={"Allow": allowed} if allowed else None)
    if isinstance(exc, (NotFound, Http404)):
        return respond(404, "Route not found.")
    if isinstance(exc, PermissionDenied):
        return respond(403, "Request is not allowed.")

    response = drf_exception_handler(exc, context)
    if response is not None:
        if response.status_code >= 500:
            logger.exception("Unhandled API error", exc_info=exc)
            return respond(500, "Internal server error.")
        detail = exc.detail if isinstance(exc, APIException) else "Request is not allowed."
        message = detail if isinstance(detail, str) else "Request is not allowed."
        return respond(response.status_code, message)

    logger.exception("Unhandled API error", exc_info=exc)
    return respond(500, "Internal server error.")


def not_found(_request, _exception=None) -> JsonResponse:
    return respond(404, "Route not found.")


def server_error(_request) -> JsonResponse:
    return respond(500, "Internal server error.")
