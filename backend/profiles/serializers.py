"""Input validation for profile payloads.

This module mirrors the key/field rules of the Node backend
(``backend/src/models/schemas.js`` and ``backend/src/modules/profile/routes.js``)
.

Allowed/protected key rules, field types, period ordering rules and the
project rules are reproduced here. HTTP-level problems raise ``fail`` from
``core.exceptions``; schema-level problems raise :class:`RecordValidation`.
"""
from __future__ import annotations

import unicodedata

from core.exceptions import fail
from core.validators import (
    InvalidValue,
    clean_calendar,
    clean_email,
    clean_number,
    clean_phone,
    clean_text,
    clean_web_url,
)

# Keys managed by the persistence layer; they can never be supplied via API.
MANAGED_KEYS = frozenset({
    "_id", "__v", "id", "publicId", "profileId", "singletonKey", "revision",
    "createdAt", "updatedAt", "storageKey", "photo", "ethnicityPreference",
})

PROFILE_KEYS = [
    "fullName", "firstName", "middleName", "lastName", "email", "phone",
    "currentLocation", "address", "dateOfBirth", "professionalHeadline",
    "currentRole", "yearsOfExperience", "employmentStatus", "professionalSummary",
    "educationSummary", "skillSummary", "githubUrl", "linkedinUrl", "portfolioUrl",
    "otherLinks", "projects",
]

SECTION_KEYS = {
    "Education": [
        "institution", "qualificationLevel", "degree", "specialization", "board",
        "location", "startDate", "endDate", "graduationYear", "grade", "isCurrent",
        "coursework",
    ],
    "WorkExperience": [
        "company", "jobTitle", "employmentType", "location", "startDate", "endDate",
        "isCurrent", "responsibilities", "achievements", "technologies",
    ],
    "Skill": ["name", "category", "proficiency", "yearsOfExperience"],
    "Certification": ["name", "issuer", "issueDate", "expiryDate", "credentialId", "credentialUrl"],
}

ADDRESS_KEYS = ["line1", "line2", "city", "region", "postalCode", "country"]
OTHER_LINK_KEYS = ["label", "url"]
PROJECT_KEYS = ["id", "name", "description", "technologies", "githubUrl", "liveUrl"]
SALARY_KEYS = ["min", "max", "currency"]
LOCATION_KEYS = ["location", "priority"]
PRIVATE_PREFERENCE_KEYS = ["optIn", "value"]
JOB_PREFERENCE_KEYS = [
    "desiredJobTitles", "employmentTypes", "workModes", "preferredLocations",
    "salary", "noticePeriodDays", "availabilityDate", "willingToRelocate",
    "willingToTravel", "workAuthorization", "requiresSponsorship", "notes",
]

ALLOWED_KEYS = {
    "UserProfile": set(PROFILE_KEYS),
    "Education": set(SECTION_KEYS["Education"]),
    "WorkExperience": set(SECTION_KEYS["WorkExperience"]),
    "Skill": set(SECTION_KEYS["Skill"]),
    "Certification": set(SECTION_KEYS["Certification"]),
    "address": set(ADDRESS_KEYS),
    "otherLinks": set(OTHER_LINK_KEYS),
    "projects": set(PROJECT_KEYS),
    "salary": set(SALARY_KEYS),
    "preferredLocation": set(LOCATION_KEYS),
    "ethnicityPreference": set(PRIVATE_PREFERENCE_KEYS),
    "JobPreferences": set(JOB_PREFERENCE_KEYS),
}


class RecordValidation(Exception):
    """Schema validation failure carrying the list of offending fields."""

    def __init__(self, fields):
        super().__init__("Record validation failed.")
        self.fields = fields


# ---------------------------------------------------------------------------
# Generic primitives
# ---------------------------------------------------------------------------


def check_keys(value, kind):
    """Reject unknown/protected keys and non-object payloads."""
    if not isinstance(value, dict):
        fail(422, "Expected a JSON object.")
    allowed = ALLOWED_KEYS.get(kind)
    if allowed is None:
        fail(422, "Unknown record kind.")
    for key in value:
        if key not in allowed or key in MANAGED_KEYS or key.startswith("$") or "." in key:
            fail(400, "Request contains an unknown or protected field.")


def _text(value, *, required=False, maximum=200, allow_empty=True):
    if value is None:
        if required:
            raise InvalidValue("required")
        return None
    if not isinstance(value, str):
        raise InvalidValue("type")
    text = value.strip()
    if required and not text:
        raise InvalidValue("required")
    if not allow_empty and not text and not required:
        raise InvalidValue("type")
    if len(text) > maximum:
        raise InvalidValue("max")
    return text


def _number(value, *, minimum=0):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise InvalidValue("type")
    number = float(value)
    if number != number or number in (float("inf"), float("-inf")) or number < minimum:
        raise InvalidValue("range")
    return value


def _integer(value, *, minimum=None, maximum=None):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise InvalidValue("type")
    if minimum is not None and value < minimum:
        raise InvalidValue("range")
    if maximum is not None and value > maximum:
        raise InvalidValue("range")
    return value


def _boolean(value):
    if value is None:
        return None
    if not isinstance(value, bool):
        raise InvalidValue("type")
    return value


def _list_of(value, validator, maximum=None):
    if not isinstance(value, list):
        raise InvalidValue("type")
    if maximum is not None and len(value) > maximum:
        raise InvalidValue("max")
    return [validator(item) for item in value]


def comparison_key(value):
    return unicodedata.normalize("NFC", value.strip()).lower()


def location_keys_unique(rows):
    keys = [comparison_key(row["location"]) for row in rows]
    priorities = [row["priority"] for row in rows]
    return len(set(keys)) == len(keys) and len(set(priorities)) == len(priorities)


# ---------------------------------------------------------------------------
# Project handling
# ---------------------------------------------------------------------------


def clean_project(item):
    check_keys(item, "projects")
    data = {}
    if "id" in item:
        identifier = item["id"]
        if isinstance(identifier, bool) or not isinstance(identifier, int) or identifier < 1 or identifier > 2**53 - 1:
            fail(400, "Invalid project ID.")
        data["id"] = identifier
    if "name" in item:
        data["name"] = _text(item["name"], required=True, allow_empty=False)
    if "description" in item:
        data["description"] = _text(item["description"], maximum=4000)
    if "technologies" in item:
        data["technologies"] = _list_of(item["technologies"], lambda v: _text(v, required=True))
    for key in ("githubUrl", "liveUrl"):
        if key in item:
            data[key] = clean_web_url(item[key])
    return data


def clean_projects(value):
    if value is None:
        return None
    if not isinstance(value, list) or len(value) > 50 or any(not isinstance(item, dict) for item in value):
        fail(422, "Expected at most 50 project objects.")
    return [clean_project(item) for item in value]


# ---------------------------------------------------------------------------
# Nested objects
# ---------------------------------------------------------------------------


def clean_address(value):
    check_keys(value, "address")
    data = {}
    for key in ADDRESS_KEYS:
        if key in value:
            data[key] = _text(value[key])
    return data


def clean_other_links(value):
    if not isinstance(value, list):
        raise RecordValidation([{"path": "otherLinks", "code": "INVALID_VALUE"}])
    data = []
    for item in value:
        check_keys(item, "otherLinks")
        entry = {}
        try:
            entry["label"] = _text(item["label"], required=True, allow_empty=False)
            entry["url"] = clean_web_url(item["url"])
        except (InvalidValue, KeyError):
            raise RecordValidation([{"path": "otherLinks", "code": "INVALID_VALUE"}])
        data.append(entry)
    return data


def clean_salary(value):
    if value is None:
        return None
    check_keys(value, "salary")
    data = {}
    if "min" in value:
        data["min"] = _number(value["min"])
    if "max" in value:
        data["max"] = _number(value["max"])
    if "currency" in value:
        currency = _text(value["currency"], maximum=3)
        if currency is not None and any(ch not in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" for ch in currency):
            raise InvalidValue("currency")
        data["currency"] = currency
    if (data.get("min") is not None or data.get("max") is not None) and not data.get("currency"):
        raise InvalidValue("currency required")
    if data.get("min") is not None and data.get("max") is not None and data["max"] < data["min"]:
        raise InvalidValue("range")
    return data


# ---------------------------------------------------------------------------
# Profile
# ---------------------------------------------------------------------------


def clean_profile(payload, *, require_full_name=True):
    """Validate and clean a UserProfile payload."""
    check_keys(payload, "UserProfile")
    if not payload.get("fullName") and payload.get("firstName") and payload.get("lastName"):
        payload = {
            **payload,
            "fullName": " ".join(
                part
                for part in (
                    payload.get("firstName"),
                    payload.get("middleName"),
                    payload.get("lastName"),
                )
                if part
            ),
        }
    errors = []
    data = {}

    def record(key):
        errors.append({"path": key, "code": "INVALID_VALUE"})

    if "fullName" in payload or require_full_name:
        try:
            data["fullName"] = _text(payload["fullName"], required=True, allow_empty=False)
        except (KeyError, InvalidValue):
            record("fullName")
    for key in ("firstName", "middleName", "lastName", "currentLocation", "employmentStatus", "professionalHeadline"):
        if key in payload:
            try:
                data[key] = _text(payload[key])
            except InvalidValue:
                record(key)
    if "email" in payload:
        try:
            data["email"] = clean_email(payload["email"])
        except InvalidValue:
            record("email")
    if "phone" in payload:
        try:
            data["phone"] = clean_phone(payload["phone"])
        except InvalidValue:
            record("phone")
    if "dateOfBirth" in payload:
        try:
            data["dateOfBirth"] = clean_calendar(payload["dateOfBirth"], past=True)
        except InvalidValue:
            record("dateOfBirth")
    if "yearsOfExperience" in payload:
        try:
            data["yearsOfExperience"] = _number(payload["yearsOfExperience"])
        except InvalidValue:
            record("yearsOfExperience")
    for key in ("professionalSummary", "educationSummary", "skillSummary"):
        if key in payload:
            try:
                data[key] = _text(payload[key], maximum=4000)
            except InvalidValue:
                record(key)
    for key in ("githubUrl", "linkedinUrl", "portfolioUrl"):
        if key in payload:
            try:
                data[key] = clean_web_url(payload[key])
            except InvalidValue:
                record(key)
    if "address" in payload:
        try:
            data["address"] = clean_address(payload["address"])
        except RecordValidation:
            record("address")
    if "otherLinks" in payload:
        try:
            data["otherLinks"] = clean_other_links(payload["otherLinks"])
        except RecordValidation:
            record("otherLinks")
    if "projects" in payload:
        try:
            data["projects"] = clean_projects(payload["projects"])
        except RecordValidation:
            record("projects")
    if errors:
        raise RecordValidation(errors)
    # Mirror the mongoose pre('validate') hook: derive fullName from parts.
    if not data.get("fullName") and data.get("firstName") and data.get("lastName"):
        data["fullName"] = " ".join(
            part for part in (data["firstName"], data.get("middleName"), data["lastName"]) if part
        )
    return data


ENTITY_REQUIRED = {
    "UserProfile": ("fullName",),
    "Education": ("institution",),
    "WorkExperience": ("company", "jobTitle"),
    "Skill": ("name",),
    "Certification": ("name", "issuer"),
    "JobPreferences": (),
    "Resume": ("originalFilename", "contentType", "sizeBytes", "storageKey"),
}


def validate_document(kind, document):
    """Validate a persisted/merged record and return its cleaned representation.

    Managed or derived keys are ignored before the record rules run so a
    document read back from MongoDB can be merged and checked again.
    """
    if kind == "UserProfile":
        payload = {
            key: document[key]
            for key in PROFILE_KEYS
            if key in document and key != "projects"
        }
        cleaned = clean_profile(payload, require_full_name=True)
    elif kind == "JobPreferences":
        payload = {key: document[key] for key in JOB_PREFERENCE_KEYS if key in document}
        cleaned = clean_job_preferences(payload)
    elif kind in SECTION_KEYS:
        payload = {key: document[key] for key in SECTION_KEYS[kind] if key in document}
        cleaned = clean_section(kind, payload)
    else:
        cleaned = dict(document)
    missing = [
        key for key in ENTITY_REQUIRED.get(kind, ()) if not document.get(key)
    ]
    if missing:
        raise RecordValidation([{"path": key, "code": "INVALID_VALUE"} for key in missing])
    return cleaned


# ---------------------------------------------------------------------------
# Section records
# ---------------------------------------------------------------------------


def _clean_section(kind, payload):
    errors = []
    data = {}

    def record(key):
        errors.append({"path": key, "code": "INVALID_VALUE"})

    for key in ALLOWED_KEYS[kind]:
        if key not in payload:
            continue
        try:
            if key in ("institution", "company", "jobTitle", "name", "issuer"):
                data[key] = _text(payload[key], required=True, allow_empty=False)
            elif key in (
                "qualificationLevel", "degree", "specialization", "board", "location",
                "grade", "category", "proficiency", "credentialId", "employmentType",
            ):
                data[key] = _text(payload[key])
            elif key in ("startDate", "endDate"):
                data[key] = clean_calendar(payload[key], month_precision=True)
            elif key in ("issueDate", "expiryDate"):
                data[key] = clean_calendar(payload[key])
            elif key == "graduationYear":
                data[key] = _integer(payload[key], minimum=1000, maximum=9999)
            elif key == "isCurrent":
                data[key] = _boolean(payload[key])
            elif key in ("responsibilities", "achievements"):
                data[key] = _list_of(payload[key], lambda v: _text(v, required=True, maximum=4000))
            elif key in ("coursework", "technologies"):
                data[key] = _list_of(payload[key], lambda v: _text(v, required=True))
            elif key == "yearsOfExperience":
                data[key] = _number(payload[key])
            elif key == "credentialUrl":
                data[key] = clean_web_url(payload[key])
            else:
                raise InvalidValue("unknown")
        except (InvalidValue, ValueError, TypeError):
            record(key)
    if kind in ("Education", "WorkExperience") and "isCurrent" not in data:
        data["isCurrent"] = False
    # Period rules (isCurrent cannot have an end date; start must not exceed end).
    start = data.get("startDate")
    end = data.get("endDate")
    is_current = data.get("isCurrent", False)
    if is_current and end:
        record("endDate")
    if start and end and end[: min(len(start), len(end))] < start[: min(len(start), len(end))]:
        record("endDate")
    if kind == "Certification":
        issue = data.get("issueDate")
        expiry = data.get("expiryDate")
        if issue and expiry and expiry[: min(len(issue), len(expiry))] < issue[: min(len(issue), len(expiry))]:
            record("expiryDate")
    if errors:
        raise RecordValidation(errors)
    return data


def clean_section(kind, payload):
    check_keys(payload, kind)
    return _clean_section(kind, payload)


# ---------------------------------------------------------------------------
# Job preferences
# ---------------------------------------------------------------------------


def clean_job_preferences(payload):
    check_keys(payload, "JobPreferences")
    errors = []
    data = {}

    def record(key):
        errors.append({"path": key, "code": "INVALID_VALUE"})

    if "desiredJobTitles" in payload:
        try:
            data["desiredJobTitles"] = _list_of(payload["desiredJobTitles"], lambda v: _text(v, required=True))
        except InvalidValue:
            record("desiredJobTitles")
    if "employmentTypes" in payload:
        try:
            data["employmentTypes"] = _list_of(payload["employmentTypes"], lambda v: _text(v, required=True))
        except InvalidValue:
            record("employmentTypes")
    if "workModes" in payload:
        try:
            data["workModes"] = _list_of(
                payload["workModes"],
                lambda v: v if v in ("onsite", "hybrid", "remote") else (_ for _ in ()).throw(InvalidValue("enum")),
            )
        except InvalidValue:
            record("workModes")
    if "preferredLocations" in payload:
        try:
            rows = payload["preferredLocations"]
            if not isinstance(rows, list) or len(rows) > 3:
                raise InvalidValue("max")
            cleaned = []
            for row in rows:
                check_keys(row, "preferredLocation")
                location = _text(row["location"], required=True, allow_empty=False)
                priority = _integer(row["priority"], minimum=1, maximum=3)
                cleaned.append({"location": location, "priority": priority})
            if not location_keys_unique(cleaned):
                raise InvalidValue("unique")
            cleaned.sort(key=lambda row: row["priority"])
            data["preferredLocations"] = cleaned
        except (InvalidValue, KeyError, TypeError):
            record("preferredLocations")
    if "salary" in payload:
        try:
            data["salary"] = clean_salary(payload["salary"])
        except (InvalidValue, RecordValidation):
            record("salary")
    if "noticePeriodDays" in payload:
        try:
            data["noticePeriodDays"] = _integer(payload["noticePeriodDays"])
        except InvalidValue:
            record("noticePeriodDays")
    if "availabilityDate" in payload:
        try:
            data["availabilityDate"] = clean_calendar(payload["availabilityDate"])
        except InvalidValue:
            record("availabilityDate")
    for key in ("willingToRelocate", "willingToTravel", "requiresSponsorship"):
        if key in payload:
            try:
                data[key] = _boolean(payload[key])
            except InvalidValue:
                record(key)
    for key in ("workAuthorization", "notes"):
        if key in payload:
            try:
                data[key] = _text(payload[key], maximum=4000)
            except InvalidValue:
                record(key)
    if errors:
        raise RecordValidation(errors)
    return data


# ---------------------------------------------------------------------------
# Private ethnicity preference
# ---------------------------------------------------------------------------


def clean_private_preference(payload):
    check_keys(payload, "ethnicityPreference")
    if set(payload) - {"optIn", "value"}:
        fail(400, "Request contains an unknown or protected field.")
    if "optIn" not in payload or not isinstance(payload["optIn"], bool):
        fail(422, "Explicit opt-in is required to store a private value.")
    if not payload["optIn"] and "value" in payload:
        fail(422, "Explicit opt-in is required to store a private value.")
    if "value" in payload and not isinstance(payload["value"], str):
        fail(422, "Expected a string.")
    return dict(payload)


# ---------------------------------------------------------------------------
# JSON body parsing
# ---------------------------------------------------------------------------


def parse_json_body(request):
    """Parse an application/json request body into a plain dict."""
    import json

    content_type = getattr(request, "content_type", None) or ""
    if content_type.split(";")[0].strip() != "application/json":
        fail(415, "Content type must be application/json.")
    if hasattr(request, "data"):
        try:
            payload = request.data
        except Exception:
            fail(400, "Malformed JSON.")
    else:
        try:
            payload = json.loads(request.body.decode("utf-8"))
        except Exception:
            fail(400, "Malformed JSON.")
    if not isinstance(payload, dict):
        fail(400, "Expected a JSON object.")
    return payload
