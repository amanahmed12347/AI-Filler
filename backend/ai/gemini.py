"""Google Gemini generate-content provider."""
from __future__ import annotations

from urllib.parse import quote

from ai.errors import AiError, upstream_error
from ai.transport import post_json

BLOCKED_REASONS = {
    "SAFETY",
    "RECITATION",
    "BLOCKLIST",
    "PROHIBITED_CONTENT",
    "SPII",
    "LANGUAGE",
    "IMAGE_SAFETY",
    "MODEL_ARMOR",
    "IMAGE_PROHIBITED_CONTENT",
    "IMAGE_RECITATION",
}


def gemini(config: dict, request: dict, signal=None) -> dict:
    generation = {"maxOutputTokens": request["max_output_tokens"]}
    if request["mode"] == "json":
        generation["responseMimeType"] = "application/json"
    if request.get("response_schema") is not None:
        generation["responseJsonSchema"] = request["response_schema"]
    if config.get("temperature") is not None:
        generation["temperature"] = config["temperature"]
    body = {
        "contents": [{"role": "user", "parts": [{"text": request["task_content"]}]}],
        "generationConfig": generation,
    }
    if request["system_instructions"]:
        body["systemInstruction"] = {
            "parts": [{"text": request["system_instructions"]}]
        }
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        + quote(config["model"], safe="")
        + ":generateContent"
    )
    result = post_json(
        url,
        {"x-goog-api-key": config["api_key"]},
        body,
        signal,
        config["max_response_bytes"],
        config["timeout_ms"],
    )
    data = result["data"] or {}
    if not result["ok"]:
        raise upstream_error(result["status"], data)
    if data.get("error"):
        raise upstream_error(int(data["error"].get("code") or 502), data)
    feedback = data.get("promptFeedback") or {}
    if feedback.get("blockReason") and feedback["blockReason"] != "BLOCK_REASON_UNSPECIFIED":
        raise AiError("AI_BLOCKED")
    candidates = data.get("candidates")
    candidate = candidates[0] if isinstance(candidates, list) and candidates else None
    if not isinstance(candidate, dict):
        raise AiError("AI_RESPONSE_INVALID")
    finish = candidate.get("finishReason")
    if finish == "MAX_TOKENS":
        raise AiError("AI_TRUNCATED")
    if finish in BLOCKED_REASONS:
        raise AiError("AI_BLOCKED")
    if finish != "STOP":
        raise AiError("AI_RESPONSE_INVALID")
    content = candidate.get("content") or {}
    parts = content.get("parts")
    if parts is not None and not isinstance(parts, list):
        raise AiError("AI_RESPONSE_INVALID")
    text = "".join(
        part["text"]
        for part in (parts or [])
        if isinstance(part, dict)
        and part.get("thought") is not True
        and isinstance(part.get("text"), str)
    )
    usage = data.get("usageMetadata") or {}
    return {
        "content": text,
        "request_id": data.get("responseId") or result["headers"].get("x-request-id"),
        "usage": {
            "inputTokens": usage.get("promptTokenCount"),
            "outputTokens": usage.get("candidatesTokenCount"),
            "totalTokens": usage.get("totalTokenCount"),
        },
    }
