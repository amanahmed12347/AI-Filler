"""Numeric public identifiers backed by a MongoDB counter collection."""
from __future__ import annotations

from pymongo import ReturnDocument

from core.exceptions import fail
from core.mongo import SEQUENCE_COLLECTION, SEQUENCE_NAMES, get_state
from core.validators import SAFE_INTEGER_MAX, InvalidValue, safe_integer


def assert_public_id(value) -> int:
    try:
        return safe_integer(value)
    except InvalidValue as exc:
        raise fail(400, "Invalid public ID.") from exc


def allocate(name: str, *, session=None) -> int:
    if name not in SEQUENCE_NAMES:
        raise ValueError("Unknown public ID sequence.")
    state = get_state()
    collection = state.collection(SEQUENCE_COLLECTION)
    result = collection.find_one_and_update(
        {"_id": name, "value": {"$gte": 0, "$lt": SAFE_INTEGER_MAX}},
        {"$inc": {"value": 1}},
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    if result is None:
        raise RuntimeError("Public ID sequence is unavailable or exhausted.")
    return assert_public_id(result["value"])
