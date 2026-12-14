"""HTTP transport with response-size limits and cooperative cancellation."""
from __future__ import annotations

import json
import threading

import requests

from ai.errors import AiError, upstream_error


class CancelToken:
    """Small abort-signal replacement used by the synchronous Django runtime."""

    def __init__(self):
        self._event = threading.Event()

    def set(self):
        self._event.set()

    def is_set(self) -> bool:
        return self._event.is_set()


def _send(url, headers, body, signal, limit, timeout_ms):
    if signal is not None and getattr(signal, "is_set", lambda: False)():
        raise AiError("AI_CANCELLED")
    try:
        response = requests.post(
            url,
            json=body,
            headers={"Content-Type": "application/json", **headers},
            timeout=max(1, timeout_ms) / 1000,
            stream=True,
            allow_redirects=False,
        )
    except requests.RequestException as exc:
        raise AiError("AI_NETWORK") from exc

    status = response.status_code
    ok = response.ok
    headers_out = {key.lower(): value for key, value in response.headers.items()}
    declared = headers_out.get("content-length")
    try:
        if declared is not None and int(declared) > limit:
            raise AiError("AI_RESPONSE_TOO_LARGE")
    except ValueError:
        pass

    chunks = []
    total = 0
    try:
        for chunk in response.iter_content(8192):
            if signal is not None and getattr(signal, "is_set", lambda: False)():
                raise AiError("AI_CANCELLED")
            total += len(chunk)
            if total > limit:
                raise AiError("AI_RESPONSE_TOO_LARGE")
            chunks.append(chunk)
    except AiError:
        raise
    except requests.RequestException as exc:
        if ok:
            raise AiError("AI_RESPONSE_INVALID") from exc
    finally:
        response.close()

    raw = b"".join(chunks)
    data = None
    if raw:
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            if ok:
                raise AiError("AI_RESPONSE_INVALID") from exc
    return {"status": status, "ok": ok, "data": data, "headers": headers_out}


def post_json(url, headers, body, signal, limit, timeout_ms=30000):
    if signal is not None and getattr(signal, "is_set", lambda: False)():
        raise AiError("AI_CANCELLED")
    result = _send(url, headers, body, signal, limit, timeout_ms)
    data = result["data"]
    if result["ok"] and (data is None or not isinstance(data, dict)):
        raise AiError("AI_RESPONSE_INVALID")
    return result


def with_deadline(timeout_ms, signal, task):
    if signal is not None and getattr(signal, "is_set", lambda: False)():
        raise AiError("AI_CANCELLED")
    try:
        return task(signal)
    except AiError:
        raise
    except Exception as exc:  # pragma: no cover - defensive conversion
        raise AiError("AI_INTERNAL") from exc
