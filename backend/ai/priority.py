"""Priority-mode provider selection over a reviewed free-model catalog."""
from __future__ import annotations

import json
import re
import time
from datetime import datetime, timezone

from ai.config import read_ai_config
from ai.errors import AiError
from ai.transport import with_deadline

RECOVERABLE = {
    "AI_CONFIGURATION",
    "AI_NETWORK",
    "AI_PROVIDER_FAILURE",
    "AI_MODEL_UNAVAILABLE",
    "AI_RATE_LIMITED",
    "AI_QUOTA_EXHAUSTED",
    "AI_TIMEOUT",
}
PROVIDERS = ("gemini", "openrouter")
DAY_MS = 86400000
_ZERO = re.compile(r"^0+(?:\.0+)?$")
_GEMINI_FREE = re.compile(r"^gemini-[\w.-]+$", re.I)
_OPENROUTER_FREE = re.compile(r"^[\w.-]+/[\w.-]+:free$", re.I)


def _zero(value) -> bool:
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return value == 0
    if isinstance(value, str) and value.strip():
        return bool(_ZERO.fullmatch(value)) and float(value) == 0
    return False


def _utc_ms(value) -> float | None:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.timestamp() * 1000
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    return None


def select_free_models(records, provider: str, now: float | None = None) -> list:
    now = time.time() * 1000 if now is None else now
    counts = {}
    for row in records:
        if isinstance(row, dict) and row.get("provider") == provider:
            identifier = row.get("id")
            counts[identifier] = counts.get(identifier, 0) + 1
    pattern = _GEMINI_FREE if provider == "gemini" else _OPENROUTER_FREE
    selected = []
    for row in records:
        if not isinstance(row, dict) or row.get("provider") != provider:
            continue
        identifier = row.get("id")
        checked = _utc_ms(row.get("checkedAt"))
        evaluation = row.get("evaluation") or {}
        accuracy = evaluation.get("accuracy")
        latency = evaluation.get("latencyMs")
        context_tokens = row.get("contextTokens")
        prices_ok = all(
            price is None or _zero(price)
            for price in (row.get("requestPrice"), row.get("reasoningPrice"))
        )
        if (
            not isinstance(identifier, str)
            or counts.get(identifier) != 1
            or not pattern.fullmatch(identifier)
            or checked is None
            or checked > now
            or now - checked > DAY_MS
            or row.get("available") is not True
            or row.get("freeTierEligible") is not True
            or not _zero(row.get("inputPrice"))
            or not _zero(row.get("outputPrice"))
            or not prices_ok
            or row.get("structuredOutput") is not True
            or not isinstance(context_tokens, int)
            or isinstance(context_tokens, bool)
            or context_tokens < 32768
            or not isinstance(accuracy, (int, float))
            or isinstance(accuracy, bool)
            or not 0 <= accuracy <= 1
            or not isinstance(latency, (int, float))
            or isinstance(latency, bool)
            or latency < 0
        ):
            continue
        selected.append(row)
    selected.sort(
        key=lambda row: (
            -row["evaluation"]["accuracy"],
            row["evaluation"]["latencyMs"],
            -row["contextTokens"],
            row["id"],
        )
    )
    return selected


def _components(env) -> dict:
    return {
        "timeoutMs": env.get("AI_TIMEOUT_MS"),
        "maxOutputTokens": env.get("AI_MAX_OUTPUT_TOKENS"),
        "maxResponseBytes": env.get("AI_MAX_RESPONSE_BYTES"),
        "temperature": env.get("AI_TEMPERATURE"),
        "outputMode": env.get("AI_STRUCTURED_OUTPUT"),
        "jsonFallback": env.get("OPENROUTER_JSON_FALLBACK"),
        "endpoint": env.get("OPENROUTER_ENDPOINT"),
    }


def create_priority_ai(env, transport, catalog, create_single):
    try:
        from ai.service import _create_single
    except Exception:  # pragma: no cover
        _create_single = None
    single = create_single or _create_single
    mock_enabled = callable(transport) and isinstance(catalog, list)

    def entry(provider):
        config = read_ai_config({**env, "AI_PROVIDER": provider})
        model = str(env.get(provider.upper() + "_MODEL") or "").strip()
        model = re.sub(r"^models/", "", model)
        service = None
        if mock_enabled and config.get("state") == "configured":
            service = single(
                {**env, "AI_PROVIDER": provider, "OPENROUTER_JSON_FALLBACK": "false"},
                transport,
            )
        return {"provider": provider, "model": model or None, "config": config, "service": service}

    entries = [entry(provider) for provider in PROVIDERS]
    primary, fallback = entries

    def describe(item):
        compatible = mock_enabled and any(
            model["id"] == item["model"]
            for model in select_free_models(catalog, item["provider"])
        )
        if item["config"].get("issue"):
            issue = item["config"]["issue"]
        elif compatible:
            issue = None
        else:
            issue = "MODEL_NOT_VERIFIED_FREE" if mock_enabled else "LIVE_DISABLED"
        return {
            "provider": item["provider"],
            "model": item["model"],
            "configuration": item["config"].get("state"),
            "issue": issue,
            "availability": (
                "mock-ready" if item["service"] and compatible else "unverified"
            ),
        }

    def ready(item) -> bool:
        return describe(item)["availability"] == "mock-ready"

    def fits(item, input, size) -> bool:
        if not ready(item):
            return False
        model = next(
            (
                candidate
                for candidate in select_free_models(catalog, item["provider"])
                if candidate["id"] == item["model"]
            ),
            None,
        )
        max_tokens = input.get("maxOutputTokens") or item["config"].get("max_output_tokens")
        return bool(model) and size + int(max_tokens or 0) <= model["contextTokens"]

    def readiness():
        configured = bool(
            mock_enabled
            and primary["model"]
            and (ready(primary) or ready(fallback))
        )
        return {
            "state": "configured" if configured else "missing",
            "provider": primary["provider"],
            "model": primary["model"],
            "priority": {
                "primary": describe(primary),
                "fallback": describe(fallback),
                "liveEnabled": False,
            },
        }

    def generate(input):
        if not isinstance(input, dict):
            raise AiError("AI_REQUEST_INVALID")
        if not isinstance(input.get("taskContent"), str) or (
            input.get("systemInstructions") is not None
            and not isinstance(input.get("systemInstructions"), str)
        ):
            raise AiError("AI_REQUEST_INVALID")
        auth = input.get("authorization") or {}
        if (
            not mock_enabled
            or not primary["model"]
            or auth.get("consent") is not True
            or auth.get("provider") != primary["provider"]
            or auth.get("model") != primary["model"]
        ):
            raise AiError("AI_CONFIGURATION")
        configured_deadline = (
            primary["config"].get("timeout_ms")
            or fallback["config"].get("timeout_ms")
            or 30000
        )
        timeout = input.get("timeoutMs") or configured_deadline
        if not isinstance(timeout, int) or isinstance(timeout, bool) or not 1 <= timeout <= configured_deadline:
            raise AiError("AI_REQUEST_INVALID")
        try:
            size = (
                len(input["taskContent"].encode("utf-8"))
                + len((input.get("systemInstructions") or "").encode("utf-8"))
                + len(json.dumps(input.get("responseSchema") or {}).encode("utf-8"))
            )
        except Exception as exc:
            raise AiError("AI_REQUEST_INVALID") from exc
        fallback_auth = auth.get("fallback") or {}
        fallback_allowed = (
            fallback_auth.get("consent") is True
            and fallback_auth.get("provider") == fallback["provider"]
            and fallback_auth.get("model") == fallback["model"]
            and fits(fallback, input, size)
        )

        def task(signal):
            deadline = time.time() * 1000 + timeout
            primary_error = None
            try:
                if not ready(primary):
                    raise AiError("AI_CONFIGURATION")
                if not fits(primary, input, size):
                    raise AiError("AI_MODEL_UNAVAILABLE")
                budget = max(1, int(timeout * 2 / 3)) if fallback_allowed else timeout
                return primary["service"].generate(
                    {**input, "signal": signal, "timeoutMs": budget}
                )
            except AiError as error:
                if (
                    (signal is not None and signal.is_set())
                    or not fallback_allowed
                    or error.code not in RECOVERABLE
                ):
                    raise
                primary_error = error.code
            remaining = min(
                fallback["config"].get("timeout_ms") or 30000,
                deadline - time.time() * 1000,
            )
            if remaining < 1:
                raise AiError("AI_TIMEOUT")
            result = fallback["service"].generate(
                {**input, "signal": signal, "timeoutMs": int(remaining)}
            )
            return {**result, "primaryError": primary_error}

        return with_deadline(timeout, input.get("signal"), task)

    return {"readiness": readiness, "generate": generate}
