"""Public DTO projection for MongoDB documents."""
from __future__ import annotations

import hashlib
from datetime import date, datetime, timezone

from bson import ObjectId

_INTERNAL_KEYS = {
    "_id",
    "__v",
    "profileId",
    "singletonKey",
    "storageKey",
    "ethnicityPreference",
}


def _project(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, dict):
        result = {}
        for key, item in value.items():
            if key in _INTERNAL_KEYS:
                continue
            result["id" if key == "publicId" else key] = _project(item)
        return result
    if isinstance(value, list):
        return [_project(item) for item in value]
    return value


def to_public(document: dict | None):
    return _project(document) if document is not None else None


def to_private_preference(document: dict | None) -> dict:
    preference = (document or {}).get("ethnicityPreference") or {}
    result = {"optIn": preference.get("optIn") is True}
    if result["optIn"] and "value" in preference:
        result["value"] = preference["value"]
    if preference.get("updatedAt") is not None:
        result["updatedAt"] = _project(preference["updatedAt"])
    return result


def profile_availability_etag(profile: dict) -> str:
    value = f"{profile['_id']}:{profile.get('revision', 0)}"
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def storage_key(document: dict | None) -> str | None:
    return (document or {}).get("storageKey")


def photo_storage_key(profile: dict | None) -> str | None:
    return ((profile or {}).get("photo") or {}).get("storageKey")
