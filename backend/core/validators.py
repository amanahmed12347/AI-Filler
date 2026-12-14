"""Strict value validation shared by the profile, resume and autofill APIs."""
from __future__ import annotations

import math
import re
from datetime import date
from urllib.parse import urlparse

SAFE_INTEGER_MAX = 2**53 - 1
_EMAIL = re.compile(r"^(?:[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+)?$", re.UNICODE)
_PHONE = re.compile(r"^[+\d\s().\-/xX#*]+$", re.UNICODE)
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class InvalidValue(ValueError):
    pass


def is_plain_dict(value) -> bool:
    return isinstance(value, dict)


def clean_text(
    value,
    *,
    maximum: int = 200,
    required: bool = False,
    allow_none: bool = True,
) -> str | None:
    if value is None:
        if required:
            raise InvalidValue("A value is required.")
        return None if allow_none else ""
    if not isinstance(value, str):
        raise InvalidValue("Expected a string.")
    value = value.strip()
    if required and not value:
        raise InvalidValue("A nonempty value is required.")
    if len(value) > maximum:
        raise InvalidValue("Value is too long.")
    if _CONTROL.search(value):
        raise InvalidValue("Value contains an unsupported control character.")
    return value


def clean_number(value, *, minimum: float = 0, integer: bool = False):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise InvalidValue("Expected a finite number.")
    number = float(value)
    if not math.isfinite(number) or number < minimum:
        raise InvalidValue("Expected a finite number.")
    if integer:
        if not float(value).is_integer() or abs(int(value)) > SAFE_INTEGER_MAX:
            raise InvalidValue("Expected a safe integer.")
        return int(value)
    return value


def clean_boolean(value):
    if value is None:
        return None
    if not isinstance(value, bool):
        raise InvalidValue("Expected a boolean.")
    return value


def safe_integer(value, *, minimum: int = 1) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise InvalidValue("Expected a safe integer.")
    if value < minimum or value > SAFE_INTEGER_MAX:
        raise InvalidValue("Expected a safe integer.")
    return value


def clean_calendar(value, *, month_precision: bool = False, past: bool = False) -> str | None:
    if value is None or value == "":
        return None if value is None else ""
    if not isinstance(value, str):
        raise InvalidValue("Invalid calendar date.")
    match = re.fullmatch(r"(\d{4})-(\d{2})(?:-(\d{2}))?" if month_precision else r"(\d{4})-(\d{2})-(\d{2})", value)
    if not match:
        raise InvalidValue("Invalid calendar date.")
    year = int(match.group(1))
    month = int(match.group(2))
    day = int(match.group(3)) if match.lastindex and match.lastindex >= 3 and match.group(3) else 1
    if year == 0:
        raise InvalidValue("Invalid calendar date.")
    try:
        parsed = date(year, month, day)
    except ValueError as exc:
        raise InvalidValue("Invalid calendar date.") from exc
    if not month_precision and match.group(3) is None:
        raise InvalidValue("Invalid calendar date.")
    if past and value >= date.today().isoformat():
        raise InvalidValue("Invalid calendar date.")
    return parsed.isoformat() if not month_precision else f"{parsed.year:04d}-{parsed.month:02d}{'' if match.group(3) is None else '-' + parsed.strftime('%d')}"


def clean_web_url(value) -> str | None:
    text = clean_text(value, maximum=2048)
    if text in (None, ""):
        return text
    if not re.match(r"^https?://", text, re.IGNORECASE) or re.search(r"\s|\\", text):
        raise InvalidValue("Expected an HTTP(S) URL without credentials.")
    parsed = urlparse(text)
    if not parsed.netloc or parsed.username or parsed.password or parsed.scheme.lower() not in {"http", "https"}:
        raise InvalidValue("Expected an HTTP(S) URL without credentials.")
    return text


def clean_email(value) -> str | None:
    text = clean_text(value, maximum=254)
    if text in (None, ""):
        return text
    if not _EMAIL.fullmatch(text):
        raise InvalidValue("Invalid email address.")
    return text


def clean_phone(value) -> str | None:
    text = clean_text(value, maximum=40)
    if text in (None, ""):
        return text
    if not _PHONE.fullmatch(text) or not re.search(r"\d", text):
        raise InvalidValue("Invalid phone number.")
    return text


def check_date_order(start: str | None, end: str | None, start_path: str, end_path: str):
    if not start or not end:
        return
    precision = min(len(start), len(end))
    if end[:precision] < start[:precision]:
        raise InvalidValue(f"{end_path} precedes {start_path}.")


def display_filename(value: str) -> str:
    filename = value.strip()
    if not filename or len(filename) > 200 or re.search(r"[/\\\x00-\x1f\x7f]", filename):
        raise InvalidValue("Invalid filename.")
    return filename


def comparison_key(value: str) -> str:
    import unicodedata

    return unicodedata.normalize("NFC", value.strip()).lower()


def validate_keys(value, allowed, *, status: int = 400, message: str = "Request contains an unknown or protected field."):
    if not is_plain_dict(value):
        from core.exceptions import fail

        fail(422, "Expected a JSON object.")
    for key in value:
        if key not in allowed or key.startswith("$") or "." in key or key in {"__proto__", "constructor", "prototype"}:
            from core.exceptions import fail

            fail(status, message)
    return value
