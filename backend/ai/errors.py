"""AI provider error codes and safe upstream error mapping."""
from __future__ import annotations

ERRORS = {
    "AI_CONFIGURATION": (503, "AI provider configuration is unavailable."),
    "AI_REQUEST_INVALID": (500, "AI request configuration is invalid."),
    "AI_AUTHENTICATION": (502, "AI provider authentication failed."),
    "AI_MODEL_UNAVAILABLE": (502, "Configured AI model is unavailable."),
    "AI_RATE_LIMITED": (429, "AI provider rate limit reached."),
    "AI_QUOTA_EXHAUSTED": (429, "AI provider quota is unavailable."),
    "AI_PROVIDER_REQUEST": (502, "AI provider rejected the request."),
    "AI_PROVIDER_FAILURE": (502, "AI provider request failed."),
    "AI_NETWORK": (502, "Could not reach the AI provider."),
    "AI_TIMEOUT": (504, "AI provider request timed out."),
    "AI_CANCELLED": (499, "AI provider request was cancelled."),
    "AI_RESPONSE_TOO_LARGE": (502, "AI provider response is too large."),
    "AI_RESPONSE_INVALID": (502, "AI provider returned an invalid response."),
    "AI_BLOCKED": (502, "AI provider blocked the response."),
    "AI_TRUNCATED": (502, "AI provider output was truncated."),
    "AI_EMPTY": (502, "AI provider returned no generated text."),
    "AI_STRUCTURED_OUTPUT": (502, "AI provider did not return a valid JSON object."),
    "AI_INTERNAL": (500, "AI request could not be completed."),
}


class AiError(Exception):
    def __init__(self, code: str):
        status, message = ERRORS[code]
        super().__init__(message)
        self.code = code
        self.suggested_http_status = status
        self.status = status


def _reasons(body) -> list:
    error = (body or {}).get("error") if isinstance(body, dict) else None
    if not isinstance(error, dict):
        return []
    reasons = [error.get("code"), error.get("status")]
    details = error.get("details")
    if isinstance(details, list):
        reasons.extend(detail.get("reason") for detail in details if isinstance(detail, dict))
    return [reason for reason in reasons if reason is not None]


def upstream_error(status: int, body) -> AiError:
    reasons = _reasons(body)
    if status in (401, 403) or any(
        reason in {
            "UNAUTHENTICATED",
            "PERMISSION_DENIED",
            "API_KEY_INVALID",
            "API_KEY_SERVICE_BLOCKED",
        }
        for reason in reasons
    ):
        return AiError("AI_AUTHENTICATION")
    if status == 404 or any(
        reason in {"model_not_found", "MODEL_NOT_FOUND"} for reason in reasons
    ):
        return AiError("AI_MODEL_UNAVAILABLE")
    if status == 402 or any(
        reason in {"QUOTA_EXCEEDED", "BILLING_DISABLED"} for reason in reasons
    ):
        return AiError("AI_QUOTA_EXHAUSTED")
    if status == 429:
        details = (((body or {}).get("error") or {}).get("details") or [])
        if any(
            isinstance(detail, dict)
            and detail.get("@type") == "type.googleapis.com/google.rpc.QuotaFailure"
            for detail in details
        ):
            return AiError("AI_QUOTA_EXHAUSTED")
        return AiError("AI_RATE_LIMITED")
    if status in (408, 504):
        return AiError("AI_TIMEOUT")
    return AiError(
        "AI_PROVIDER_REQUEST" if 400 <= status < 500 else "AI_PROVIDER_FAILURE"
    )
