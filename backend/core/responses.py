"""JSON response envelope shared by every API route."""
from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from bson import ObjectId
from django.http import JsonResponse

_MISSING = object()


def timestamp() -> str:
    return (
        datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def json_safe(value: Any) -> Any:
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, dict):
        return {str(key): json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    return value


def respond(
    status: int,
    message: str,
    data: Any = _MISSING,
    headers: dict[str, str] | None = None,
) -> JsonResponse:
    body: dict[str, Any] = {
        "success": status < 400,
        "message": message,
        "timestamp": timestamp(),
    }
    if data is not _MISSING:
        body["data"] = json_safe(data)
    response = JsonResponse(body, status=status, safe=False)
    if headers:
        for key, value in headers.items():
            response[key] = value
    return response


def send(
    status: int,
    message: str,
    data: Any = _MISSING,
    version: int | None = None,
) -> JsonResponse:
    headers = {"ETag": f'"{version}"'} if version is not None else None
    return respond(status, message, data, headers=headers)
