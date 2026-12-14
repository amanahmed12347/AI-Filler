"""Small request helpers shared by the API views."""
from __future__ import annotations

import re

from django.conf import settings

from core.exceptions import fail
from profiles.serializers import parse_json_body

_PUBLIC_ID = re.compile(r"^[1-9]\d*$")
_REVISION = re.compile(r'^"(0|[1-9]\d*)"$')
SAFE_INTEGER_MAX = 2**53 - 1


def origin(request):
    return request.META.get("HTTP_ORIGIN")


def is_direct_extension(request) -> bool:
    return (
        request.method == "POST"
        and request.path in {"/api/autofill/analyze", "/api/agent/chat"}
        and origin(request) == settings.CONFIG.extension_origin
    )


def require_local_origin(request) -> None:
    if origin(request) != settings.CONFIG.frontend_origin:
        fail(403, "Request origin is not allowed.")


def parse_public_id(value) -> int:
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        fail(400, "Invalid public ID.")
    text = str(value)
    if not _PUBLIC_ID.fullmatch(text):
        fail(400, "Invalid public ID.")
    number = int(text)
    if number > SAFE_INTEGER_MAX:
        fail(400, "Invalid public ID.")
    return number


def parse_revision(request) -> int:
    value = request.META.get("HTTP_IF_MATCH")
    if value is None:
        fail(428, "If-Match is required.")
    if not _REVISION.fullmatch(value):
        fail(400, "If-Match must contain a quoted revision.")
    revision = int(value[1:-1])
    if revision > SAFE_INTEGER_MAX:
        fail(400, "If-Match must contain a quoted revision.")
    return revision


def json_body(request) -> dict:
    return parse_json_body(request)


def translate_repository_error(exc: Exception) -> None:
    """Convert repository/schema failures into the shared API envelope."""
    from pymongo.errors import DuplicateKeyError

    from core.repository import RepositoryError
    from core.validators import InvalidValue
    from profiles.serializers import RecordValidation

    if isinstance(exc, RepositoryError):
        if exc.code == "RECORD_NOT_FOUND":
            fail(404, "Record not found.")
        if exc.code == "REVISION_CONFLICT":
            fail(412, "Profile revision is stale.")
        if exc.code == "DUPLICATE":
            fail(409, "Record already exists or conflicts with saved data.")
        if exc.code == "INVALID_PROJECT_ID":
            fail(
                422,
                "Invalid or repeated project ID.",
                {"fields": [{"path": "projects", "code": "INVALID_PROJECT_ID"}]},
            )
        fail(500, "Internal server error.")
    if isinstance(exc, RecordValidation):
        fail(422, "Record validation failed.", {"fields": exc.fields})
    if isinstance(exc, DuplicateKeyError):
        fail(409, "Record already exists or conflicts with saved data.")
    if isinstance(exc, InvalidValue):
        fail(422, "Invalid value.")
    if isinstance(exc, TypeError):
        if str(exc) == "Invalid or repeated project ID.":
            fail(
                422,
                "Invalid or repeated project ID.",
                {"fields": [{"path": "projects", "code": "INVALID_PROJECT_ID"}]},
            )
        fail(422, "Invalid value.")
    raise exc
