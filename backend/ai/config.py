"""Environment-driven AI provider configuration."""
from __future__ import annotations

import os
import re

OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions"
_OPENROUTER_MODEL = re.compile(r"^[a-z0-9._-]+/[a-z0-9._-]+(?::[a-z0-9._-]+)?$", re.I)
_OPENROUTER_RESERVED = re.compile(r"^openrouter/(?:auto|free)(?::|$)", re.I)
_GEMINI_MODEL = re.compile(r"^gemini-[a-z0-9][a-z0-9.-]*$", re.I)
_KEY = re.compile(r"^[\x21-\x7e]+$")
_REPLACE_KEY = re.compile(r"^replace[_-]", re.I)
_DIGITS = re.compile(r"^\d+$")
_TEMPERATURE = re.compile(r"^\d+(?:\.\d+)?$")


def _variable(env, name: str) -> str:
    value = env.get(name)
    return value.strip() if isinstance(value, str) else ""


def _integer(env, name: str, fallback: int, minimum: int, maximum: int):
    raw = _variable(env, name)
    if raw and not _DIGITS.fullmatch(raw):
        return None
    try:
        value = int(raw) if raw else fallback
    except ValueError:
        return None
    return value if minimum <= value <= maximum else None


def read_ai_config(env=None) -> dict:
    env = os.environ if env is None else env
    provider = _variable(env, "AI_PROVIDER")
    if not provider:
        return {"state": "missing", "issue": "PROVIDER_MISSING"}
    if provider not in ("openrouter", "gemini"):
        return {"state": "invalid", "issue": "PROVIDER_UNSUPPORTED"}

    prefix = "OPENROUTER" if provider == "openrouter" else "GEMINI"
    api_key = _variable(env, prefix + "_API_KEY")
    configured_model = _variable(env, prefix + "_MODEL")
    model = (
        re.sub(r"^models/", "", configured_model)
        if provider == "gemini"
        else configured_model
    )
    if not api_key or not model:
        return {
            "state": "missing",
            "provider": provider,
            "issue": "KEY_MISSING" if not api_key else "MODEL_MISSING",
        }
    valid_model = (
        bool(_OPENROUTER_MODEL.fullmatch(model))
        and not _OPENROUTER_RESERVED.match(model)
        if provider == "openrouter"
        else bool(_GEMINI_MODEL.fullmatch(model))
    )
    if not valid_model or len(model) > 160:
        return {"state": "invalid", "provider": provider, "issue": "MODEL_INVALID"}
    if (
        not _KEY.fullmatch(api_key)
        or len(api_key) > 512
        or _REPLACE_KEY.match(api_key)
    ):
        return {"state": "invalid", "provider": provider, "issue": "KEY_INVALID"}

    timeout_ms = _integer(env, "AI_TIMEOUT_MS", 30000, 1, 120000)
    max_output_tokens = _integer(env, "AI_MAX_OUTPUT_TOKENS", 4096, 1, 65536)
    max_response_bytes = _integer(env, "AI_MAX_RESPONSE_BYTES", 1048576, 1024, 4194304)
    raw_temperature = _variable(env, "AI_TEMPERATURE")
    temperature = None
    if raw_temperature:
        if not _TEMPERATURE.fullmatch(raw_temperature):
            return {"state": "invalid", "provider": provider, "issue": "OPTIONS_INVALID"}
        temperature = float(raw_temperature)
    output_mode = _variable(env, "AI_STRUCTURED_OUTPUT") or "json"
    fallback = _variable(env, "OPENROUTER_JSON_FALLBACK")
    endpoint = _variable(env, "OPENROUTER_ENDPOINT") or OPENROUTER_ENDPOINT

    if (
        not timeout_ms
        or not max_output_tokens
        or not max_response_bytes
        or (raw_temperature and (temperature is None or temperature > 2))
        or output_mode not in ("json", "text")
        or (
            provider == "openrouter"
            and (
                endpoint != OPENROUTER_ENDPOINT
                or (fallback and fallback not in ("true", "false"))
            )
        )
    ):
        return {"state": "invalid", "provider": provider, "issue": "OPTIONS_INVALID"}

    return {
        "state": "configured",
        "provider": provider,
        "model": model,
        "api_key": api_key,
        "timeout_ms": timeout_ms,
        "max_output_tokens": max_output_tokens,
        "max_response_bytes": max_response_bytes,
        "temperature": temperature,
        "output_mode": output_mode,
        "endpoint": endpoint,
        "json_fallback": provider == "openrouter" and fallback == "true",
    }
