"""OpenRouter chat-completions provider."""
from __future__ import annotations

import re

from ai.errors import AiError, upstream_error
from ai.transport import post_json

_UNSUPPORTED_MESSAGE = re.compile(
    r"^(?:unsupported response_format(?: type)?\b|response_format(?: .{1,48})? "
    r"(?:is not supported|is unsupported)\b)",
    re.I,
)


def _unsupported_object_mode(error) -> bool:
    if not isinstance(error, dict):
        return False
    if error.get("code") == "response_format_not_supported":
        return True
    message = error.get("message")
    if not isinstance(message, str):
        return False
    return bool(_UNSUPPORTED_MESSAGE.match(message.strip()))


def openrouter(config: dict, request: dict, signal=None) -> dict:
    body = {
        "model": config["model"],
        "stream": False,
        "max_completion_tokens": request["max_output_tokens"],
        "messages": [
            *(
                [{"role": "system", "content": request["system_instructions"]}]
                if request["system_instructions"]
                else []
            ),
            {"role": "user", "content": request["task_content"]},
        ],
        "provider": {"require_parameters": True, "allow_fallbacks": False},
    }
    if config.get("temperature") is not None:
        body["temperature"] = config["temperature"]
    if request.get("response_schema") is not None:
        body["response_format"] = {
            "type": "json_schema",
            "json_schema": {
                "name": "result",
                "strict": True,
                "schema": request["response_schema"],
            },
        }
    elif request["mode"] == "json":
        body["response_format"] = {"type": "json_object"}

    def send(payload):
        return post_json(
            config["endpoint"],
            {"Authorization": "Bearer " + config["api_key"]},
            payload,
            signal,
            config["max_response_bytes"],
            config["timeout_ms"],
        )

    result = send(body)
    if (
        config.get("json_fallback")
        and (body.get("response_format") or {}).get("type") == "json_object"
        and result["status"] == 400
        and _unsupported_object_mode(((result["data"] or {}).get("error")))
    ):
        compatibility = dict(body)
        compatibility.pop("response_format", None)
        result = send(compatibility)

    data = result["data"] or {}
    if not result["ok"]:
        raise upstream_error(result["status"], data)
    if data.get("error"):
        raise upstream_error(int(data["error"].get("code") or 502), data)
    choices = data.get("choices")
    choice = choices[0] if isinstance(choices, list) and choices else None
    if isinstance(choice, dict) and choice.get("error"):
        raise upstream_error(int(choice["error"].get("code") or 502), {"error": choice["error"]})
    if not isinstance(choice, dict):
        raise AiError("AI_RESPONSE_INVALID")
    finish = choice.get("finish_reason")
    message = choice.get("message") if isinstance(choice.get("message"), dict) else {}
    if finish == "length":
        raise AiError("AI_TRUNCATED")
    if finish == "content_filter" or message.get("refusal"):
        raise AiError("AI_BLOCKED")
    if finish != "stop":
        raise AiError("AI_RESPONSE_INVALID")
    usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
    return {
        "content": message.get("content"),
        "request_id": data.get("id") or result["headers"].get("x-request-id"),
        "usage": {
            "inputTokens": usage.get("prompt_tokens"),
            "outputTokens": usage.get("completion_tokens"),
            "totalTokens": usage.get("total_tokens"),
        },
    }
