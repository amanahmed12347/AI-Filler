"""Provider-independent AI service facade."""
from __future__ import annotations

import json
import os
import re
import threading

from ai.config import read_ai_config
from ai.errors import AiError
from ai.gemini import gemini
from ai.openrouter import openrouter
from ai.priority import create_priority_ai
from ai.transport import with_deadline

PROVIDERS = {"openrouter": openrouter, "gemini": gemini}
FORBIDDEN_KEYS = {"__proto__", "prototype", "constructor"}
_REQUEST_ID = re.compile(r"^[a-zA-Z0-9._:-]{1,160}$")
_singleton = None
_lock = threading.Lock()


def _is_object(value) -> bool:
    return isinstance(value, dict)


def json_object(content: str) -> dict:
    def pairs(items):
        for key, _ in items:
            if key in FORBIDDEN_KEYS:
                raise ValueError("forbidden key")
        return dict(items)

    try:
        parsed = json.loads(content, object_pairs_hook=pairs)
    except Exception as exc:
        raise AiError("AI_STRUCTURED_OUTPUT") from exc
    if not isinstance(parsed, dict):
        raise AiError("AI_STRUCTURED_OUTPUT")
    return parsed


def _is_integer(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def validate_request(config, request: dict) -> dict:
    if not _is_object(request):
        raise AiError("AI_REQUEST_INVALID")
    system_instructions = request.get("systemInstructions", "")
    task_content = request.get("taskContent")
    response_schema = request.get("responseSchema")
    signal = request.get("signal")
    timeout_ms = request.get("timeoutMs", config.get("timeout_ms"))
    max_output_tokens = request.get("maxOutputTokens", config.get("max_output_tokens"))
    mode = request.get("mode") or ("json" if response_schema is not None else config.get("output_mode"))
    if (
        not isinstance(system_instructions, str)
        or not isinstance(task_content, str)
        or not task_content.strip()
        or len(system_instructions.encode("utf-8")) + len(task_content.encode("utf-8")) > 131072
        or mode not in ("json", "text")
        or (signal is not None and not hasattr(signal, "is_set"))
        or not _is_integer(timeout_ms)
        or not 1 <= timeout_ms <= config["timeout_ms"]
        or not _is_integer(max_output_tokens)
        or not 1 <= max_output_tokens <= config["max_output_tokens"]
    ):
        raise AiError("AI_REQUEST_INVALID")
    schema = None
    if response_schema is not None:
        if not _is_object(response_schema) or response_schema.get("type") != "object" or mode != "json":
            raise AiError("AI_REQUEST_INVALID")
        try:
            encoded = json.dumps(response_schema, separators=(",", ":"))
            if len(encoded.encode("utf-8")) > 32768:
                raise ValueError
            schema = json.loads(encoded)
        except Exception as exc:
            raise AiError("AI_REQUEST_INVALID") from exc
    instructions = (
        "\n".join(
            part
            for part in (system_instructions, "Return exactly one JSON object.")
            if part
        )
        if mode == "json"
        else system_instructions
    )
    return {
        "system_instructions": instructions,
        "task_content": task_content,
        "mode": mode,
        "response_schema": schema,
        "signal": signal,
        "timeout_ms": timeout_ms,
        "max_output_tokens": max_output_tokens,
    }


def _create_single(env, transport=None):
    config = read_ai_config(env)

    def readiness():
        result = {"state": config.get("state")}
        if config.get("provider"):
            result["provider"] = config["provider"]
        if config.get("model"):
            result["model"] = config["model"]
        if config.get("issue"):
            result["issue"] = config["issue"]
        return result

    def generate(input):
        if config.get("state") != "configured":
            raise AiError("AI_CONFIGURATION")
        request = validate_request(config, input)
        try:
            response = with_deadline(
                request["timeout_ms"],
                request["signal"],
                lambda signal: PROVIDERS[config["provider"]](config, request, signal),
            )
            content = response.get("content")
            if content is not None and not isinstance(content, str):
                raise AiError("AI_RESPONSE_INVALID")
            if not isinstance(content, str) or not content.strip():
                raise AiError("AI_EMPTY")
            if config["api_key"] in content:
                raise AiError("AI_RESPONSE_INVALID")
            result = {
                "provider": config["provider"],
                "model": config["model"],
                "content": content,
                "status": "COMPLETED",
            }
            if request["mode"] == "json":
                result["json"] = json_object(content)
            usage = {
                key: value
                for key, value in (response.get("usage") or {}).items()
                if _is_integer(value) and value >= 0
            }
            if usage:
                result["usage"] = usage
            request_id = response.get("request_id")
            if (
                isinstance(request_id, str)
                and _REQUEST_ID.fullmatch(request_id)
                and config["api_key"] not in request_id
            ):
                result["requestId"] = request_id
            return result
        except AiError:
            raise
        except Exception as exc:
            raise AiError("AI_INTERNAL") from exc

    return {"readiness": readiness, "generate": generate}


def create_ai_service(env=None, transport=None, catalog=None):
    env = dict(os.environ if env is None else env)
    if env.get("AI_PROVIDER") == "priority":
        return create_priority_ai(
            env, transport, catalog, lambda scoped_env, _transport: _create_single(scoped_env)
        )
    return _create_single(env, transport)


def get_ai_service():
    global _singleton
    if _singleton is None:
        with _lock:
            if _singleton is None:
                _singleton = create_ai_service()
    return _singleton


def reset_ai_service() -> None:
    global _singleton
    with _lock:
        _singleton = None
