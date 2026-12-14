"""MongoDB repository layer for the profile, resume and preference APIs.

The public API is expressed as plain dictionaries so views and the AI modules
stay independent of any database driver. Every multi-record profile write runs
inside a MongoDB transaction and bumps the profile revision exactly once.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Callable

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from core.ids import allocate, assert_public_id
from core.mongo import get_state
from core.transactions import in_transaction
from profiles import serializers

_MISSING = object()
_RESUME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

OWNED_KINDS = (
    "Education",
    "WorkExperience",
    "Skill",
    "Certification",
    "JobPreferences",
    "Resume",
)
MANAGED_FIELDS = {
    "_id",
    "__v",
    "id",
    "publicId",
    "profileId",
    "singletonKey",
    "revision",
    "createdAt",
    "updatedAt",
}
SAFE_INTEGER_MAX = 2**53 - 1


class RepositoryError(Exception):
    """Database-level failure with a stable code for the API layer."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _collection(name: str):
    return get_state().collection(name)


def _input_fields(input: dict, extra: tuple[str, ...] = ()) -> dict:
    if not isinstance(input, dict):
        raise TypeError("Expected a plain object.")
    for key, value in input.items():
        if (
            key in MANAGED_FIELDS
            or key in extra
            or any(char in key for char in ".$")
            or key in {"__proto__", "constructor", "prototype"}
        ):
            raise TypeError("Invalid or managed field.")
    return input


def _clean_resume(payload: dict) -> dict:
    """Validate resume metadata created by the upload parser or primary swap."""
    data = {}
    if "isPrimary" in payload:
        if not isinstance(payload["isPrimary"], bool):
            raise TypeError("Expected a boolean.")
        data["isPrimary"] = payload["isPrimary"]
    for key in ("originalFilename", "storageKey", "contentType", "sizeBytes", "uploadedAt"):
        if key not in payload:
            continue
        value = payload[key]
        if key == "originalFilename":
            text = serializers._text(value, required=True, allow_empty=False)
            if any(char in text for char in ("/", "\\")) or any(ord(char) < 32 for char in text):
                raise TypeError("Invalid filename.")
            data[key] = text
        elif key == "storageKey":
            text = serializers._text(value, required=True, allow_empty=False)
            if not text.replace("-", "").replace("_", "").replace(".", "").isalnum():
                raise TypeError("Invalid storage key.")
            data[key] = text
        elif key == "contentType":
            if value not in _RESUME_TYPES:
                raise TypeError("Unsupported resume type.")
            data[key] = value
        elif key == "sizeBytes":
            if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= 10 * 1024 * 1024:
                raise TypeError("Invalid resume size.")
            data[key] = value
        elif key == "uploadedAt":
            data[key] = value
    if "uploadedAt" not in data:
        data["uploadedAt"] = _now()
    return data


def _assert_project_id(value) -> int:
    try:
        return assert_public_id(value)
    except Exception as exc:
        raise RepositoryError("INVALID_PROJECT_ID", "Invalid project ID.") from exc


def _replace_projects(current: list[dict], replacements) -> list[dict]:
    if not isinstance(replacements, list) or len(replacements) > 50:
        raise TypeError("Projects must be an array with at most 50 entries.")
    existing_ids = {project.get("publicId") for project in current}
    used: set[int] = set()
    result = []
    for item in replacements:
        if not isinstance(item, dict):
            raise TypeError("Expected a project object.")
        fields = dict(item)
        identifier = fields.pop("id", None)
        serializers.check_keys(item, "projects")
        if identifier is not None:
            identifier = _assert_project_id(identifier)
            if identifier not in existing_ids or identifier in used:
                raise RepositoryError(
                    "INVALID_PROJECT_ID", "Invalid or repeated project ID."
                )
            used.add(identifier)
        cleaned = serializers.clean_project({**fields, **({"id": identifier} if identifier else {})})
        cleaned.pop("id", None)
        public_id = identifier if identifier is not None else allocate("Project")
        result.append({**cleaned, "publicId": public_id})
    return result


def create_profile(input: dict) -> dict:
    payload = dict(_input_fields(input))
    projects = payload.pop("projects", [])
    cleaned = serializers.clean_profile(payload, require_full_name=True)
    initial_projects = _replace_projects([], projects)
    document = {
        **cleaned,
        "publicId": allocate("UserProfile"),
        "singletonKey": "local",
        "projects": initial_projects,
        "revision": 0,
        "createdAt": _now(),
        "updatedAt": _now(),
    }
    try:
        result = _collection("UserProfile").insert_one(document)
    except DuplicateKeyError as exc:
        raise RepositoryError(
            "DUPLICATE", "Profile already exists or conflicts with saved data."
        ) from exc
    return _collection("UserProfile").find_one({"_id": result.inserted_id})


def get_owner(projection: dict | None = None) -> dict | None:
    return _collection("UserProfile").find_one({"singletonKey": "local"}, projection)


def get_owned(kind: str, profile_public_id, projection: dict | None = None) -> dict | None:
    if kind not in OWNED_KINDS:
        raise TypeError("Unknown related model.")
    public_id = assert_public_id(profile_public_id)
    owner = _collection("UserProfile").find_one(
        {"publicId": public_id}, {"_id": 1}
    )
    if not owner:
        raise RepositoryError("RECORD_NOT_FOUND", "Record does not exist.")
    return owner


def list_owned(kind: str, profile_public_id) -> list[dict]:
    if kind not in OWNED_KINDS:
        raise TypeError("Unknown related model.")
    public_id = assert_public_id(profile_public_id)
    owner = _collection("UserProfile").find_one({"publicId": public_id}, {"_id": 1})
    if not owner:
        raise RepositoryError("RECORD_NOT_FOUND", "Record does not exist.")
    if kind == "Resume":
        cursor = (
            _collection(kind)
            .find({"profileId": owner["_id"]})
            .sort([("uploadedAt", -1), ("publicId", -1)])
        )
    else:
        cursor = _collection(kind).find({"profileId": owner["_id"]}).sort("publicId", 1)
    return list(cursor)


def skill_candidates(profile_public_id, name: str) -> list[dict]:
    if not isinstance(name, str) or not name.strip():
        raise TypeError("Expected a skill name.")
    key = serializers.comparison_key(name)
    return [
        row
        for row in list_owned("Skill", profile_public_id)
        if serializers.comparison_key(row.get("name") or "") == key
    ]


class WriteOps:
    """Operations available inside a single profile transaction."""

    def __init__(self, profile: dict, session):
        self.profile = profile
        self.session = session

    def _find_owned(
        self, name: str, public_id: int, projection: dict | None = None
    ) -> dict:
        if name not in OWNED_KINDS:
            raise TypeError("Unknown related model.")
        assert_public_id(public_id)
        document = _collection(name).find_one(
            {"profileId": self.profile["_id"], "publicId": public_id},
            projection,
            session=self.session,
        )
        if not document:
            raise RepositoryError("RECORD_NOT_FOUND", "Record does not exist.")
        return document

    def update_profile(self, input: dict) -> dict:
        payload = dict(_input_fields(input))
        projects = payload.pop("projects", None)
        cleaned = serializers.clean_profile(payload, require_full_name=False)
        merged = {**self.profile, **cleaned}
        if projects is not None:
            merged["projects"] = _replace_projects(
                self.profile.get("projects") or [], projects
            )
        validated = serializers.validate_document("UserProfile", merged)
        update = dict(validated)
        if projects is not None:
            update["projects"] = merged["projects"]
        update["updatedAt"] = _now()
        _collection("UserProfile").update_one(
            {"_id": self.profile["_id"]}, {"$set": update}, session=self.session
        )
        self.profile.update(update)
        return self.profile

    def create(self, name: str, input: dict) -> dict:
        if name not in OWNED_KINDS:
            raise TypeError("Unknown related model.")
        payload = _input_fields(input, ("ethnicityPreference",))
        if name == "Resume":
            cleaned = _clean_resume(payload)
        elif name == "JobPreferences":
            cleaned = serializers.clean_job_preferences(payload)
        else:
            cleaned = serializers.clean_section(name, payload)
        document = {
            **cleaned,
            "profileId": self.profile["_id"],
            "publicId": allocate(name, session=self.session),
        }
        _collection(name).insert_one(document, session=self.session)
        return _collection(name).find_one(
            {"_id": document["_id"]}, session=self.session
        )

    def update(self, name: str, public_id: int, input: dict) -> dict:
        if name not in OWNED_KINDS:
            raise TypeError("Unknown related model.")
        immutable = ("uploadedAt", "storageKey") if name == "Resume" else ()
        payload = _input_fields(input, ("ethnicityPreference", *immutable))
        document = self._find_owned(name, public_id)
        if name == "Resume":
            cleaned = _clean_resume(payload)
        elif name == "JobPreferences":
            cleaned = serializers.clean_job_preferences(payload)
        else:
            cleaned = serializers.clean_section(name, payload)
        merged = {**document, **cleaned}
        if name == "Resume":
            validated = {
                **cleaned,
                "originalFilename": document["originalFilename"],
                "storageKey": document["storageKey"],
                "contentType": document["contentType"],
                "sizeBytes": document["sizeBytes"],
                "uploadedAt": document["uploadedAt"],
            }
        else:
            validated = serializers.validate_document(name, merged)
        _collection(name).update_one(
            {"_id": document["_id"]}, {"$set": validated}, session=self.session
        )
        return _collection(name).find_one(
            {"_id": document["_id"]}, session=self.session
        )

    def list_resumes(self) -> list[dict]:
        return list(
            _collection("Resume")
            .find({"profileId": self.profile["_id"]}, session=self.session)
            .sort([("uploadedAt", -1), ("publicId", -1)])
        )

    def photo_key(self):
        return (self.profile.get("photo") or {}).get("storageKey")

    def set_photo(self, photo: dict | None) -> dict:
        _collection("UserProfile").update_one(
            {"_id": self.profile["_id"]},
            {"$set": {"photo": photo, "updatedAt": _now()}},
            session=self.session,
        )
        self.profile["photo"] = photo
        return self.profile

    def update_job_preferences(self, input: dict) -> dict:
        fields = dict(_input_fields(input, ("ethnicityPreference",)))
        cleaned = serializers.clean_job_preferences(fields)
        document = _collection("JobPreferences").find_one(
            {"profileId": self.profile["_id"]}, session=self.session
        )
        if not document:
            document = {
                "profileId": self.profile["_id"],
                "publicId": allocate("JobPreferences", session=self.session),
            }
        salary = cleaned.pop("salary", _MISSING)
        changes = dict(cleaned)
        if salary is not _MISSING:
            if salary is None:
                changes["salary"] = None
            else:
                changes["salary"] = {**(document.get("salary") or {}), **salary}
        if document.get("_id"):
            _collection("JobPreferences").update_one(
                {"_id": document["_id"]}, {"$set": changes}, session=self.session
            )
            return _collection("JobPreferences").find_one(
                {"_id": document["_id"]}, session=self.session
            )
        document.update(changes)
        _collection("JobPreferences").insert_one(document, session=self.session)
        return _collection("JobPreferences").find_one(
            {"_id": document["_id"]}, session=self.session
        )

    def set_private_preference(self, input: dict) -> dict:
        fields = _input_fields(input)
        if (
            not isinstance(fields.get("optIn"), bool)
            or any(key not in ("optIn", "value") for key in fields)
        ):
            raise TypeError("Explicit private preference consent is required.")
        if not fields["optIn"] and "value" in fields:
            raise TypeError("Opt-in is required to set a private preference value.")
        document = _collection("JobPreferences").find_one(
            {"profileId": self.profile["_id"]}, session=self.session
        )
        if not document:
            document = {
                "profileId": self.profile["_id"],
                "publicId": allocate("JobPreferences", session=self.session),
            }
        preference = document.get("ethnicityPreference") or {}
        if fields["optIn"]:
            value = fields["value"] if "value" in fields else preference.get("value")
        else:
            value = None
        preference = {"optIn": fields["optIn"], "updatedAt": _now()}
        if value is not None:
            preference["value"] = value
        document["ethnicityPreference"] = preference
        if document.get("_id"):
            _collection("JobPreferences").update_one(
                {"_id": document["_id"]},
                {"$set": {"ethnicityPreference": preference}},
                session=self.session,
            )
            return _collection("JobPreferences").find_one(
                {"_id": document["_id"]}, session=self.session
            )
        _collection("JobPreferences").insert_one(document, session=self.session)
        return _collection("JobPreferences").find_one(
            {"_id": document["_id"]}, session=self.session
        )

    def remove(self, name: str, public_id: int) -> None:
        document = self._find_owned(name, public_id)
        _collection(name).delete_one(
            {"_id": document["_id"]}, session=self.session
        )

    def delete_profile_metadata(self) -> None:
        for name in OWNED_KINDS:
            _collection(name).delete_many(
                {"profileId": self.profile["_id"]}, session=self.session
            )
        _collection("UserProfile").delete_one(
            {"_id": self.profile["_id"]}, session=self.session
        )


def with_profile_write(
    profile_public_id,
    work: Callable[[WriteOps, int], object],
    *,
    revision: int | None = None,
):
    profile_id = assert_public_id(profile_public_id)
    if revision is not None and (
        isinstance(revision, bool)
        or not isinstance(revision, int)
        or revision < 0
        or revision > SAFE_INTEGER_MAX
    ):
        raise TypeError("Invalid revision.")

    def transaction(session):
        revision_filter = {"$lt": SAFE_INTEGER_MAX}
        if revision is not None:
            revision_filter["$eq"] = revision
        profile = _collection("UserProfile").find_one_and_update(
            {"publicId": profile_id, "revision": revision_filter},
            {"$inc": {"revision": 1}, "$set": {"updatedAt": _now()}},
            return_document=ReturnDocument.AFTER,
            session=session,
        )
        if not profile:
            if not _collection("UserProfile").find_one(
                {"publicId": profile_id}, {"_id": 1}, session=session
            ):
                raise RepositoryError("RECORD_NOT_FOUND", "Record does not exist.")
            raise RepositoryError(
                "REVISION_CONFLICT", "Profile revision is stale or exhausted."
            )
        return work(WriteOps(profile, session), profile["revision"])

    return in_transaction(transaction)
