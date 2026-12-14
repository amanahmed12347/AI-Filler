"""Resume preview, generation and approval workflow."""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import time
from datetime import datetime, timezone

from ai.errors import AiError
from ai.service import get_ai_service
from core import repository
from core.exceptions import fail
from core.mongo import get_state
from core.serialization import to_public
from profiles import serializers
from resumes.extraction.draft import (
    MODELS_BY_SECTION,
    approved_changes,
    extraction_prompt,
    parse_draft,
    snapshot_records,
    validate_keys,
)
from resumes.extraction.text import TEXT_LIMIT, extract_document
from resumes.format import DOCX_MIME, PDF_MIME
from resumes.storage import get_resumes

TOKEN_PATTERN = re.compile(r"^[a-f0-9]{48}$")
TEN_MINUTES = 10 * 60 * 1000
_MISSING = object()


class TokenCache:
    def __init__(self):
        self.entries = {}

    def create(self, value, ttl):
        if len(self.entries) >= 64:
            fail(429, "Too many pending resume processing requests.")
        token = secrets.token_hex(24)
        expires_at = time.time() * 1000 + ttl
        self.entries[token] = {**value, "expiresAt": expires_at}
        return {"token": token, "expiresAt": _iso(expires_at)}

    def get(self, token, type_, context):
        if not isinstance(token, str) or not TOKEN_PATTERN.fullmatch(token):
            fail(400, "Invalid resume processing token.")
        entry = self.entries.get(token)
        if (
            not entry
            or entry["expiresAt"] <= time.time() * 1000
            or entry.get("type") != type_
            or entry.get("resumeId") != context["resume"]["publicId"]
            or entry.get("storageKey") != context["resume"]["storageKey"]
            or entry.get("profileId") != context["profile"]["publicId"]
        ):
            fail(409, "Resume processing token is expired, used or unrelated.")
        return entry

    def remove(self, token):
        self.entries.pop(token, None)


def _iso(milliseconds):
    return (
        datetime.fromtimestamp(milliseconds / 1000, tz=timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def _permitted_text(preview, edited):
    if edited is _MISSING:
        return preview
    if not isinstance(edited, str) or not edited.strip() or len(edited) > TEXT_LIMIT * 2:
        fail(422, "Permitted text must contain a nonempty subset of the preview.")
    characters = list(edited)
    if len(characters) > TEXT_LIMIT:
        fail(422, "Permitted text exceeds the preview limit.")
    index = 0
    for char in preview:
        if char == characters[index]:
            index += 1
            if index == len(characters):
                return edited
    fail(422, "Permitted text may remove characters from the preview but may not add or reorder them.")


def _canonical(value):
    if isinstance(value, list):
        return [_canonical(item) for item in value]
    if isinstance(value, dict):
        return {key: _canonical(value[key]) for key in sorted(value)}
    return value


def _fingerprint(input, revision):
    return hashlib.sha256(
        json.dumps(_canonical({"input": input, "revision": revision}), separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def _context(resume_id):
    profile = repository.get_owner()
    if not profile:
        fail(404, "Profile not found.")
    resume = get_state().collection("Resume").find_one(
        {"publicId": resume_id, "profileId": profile["_id"]}
    )
    if not resume:
        fail(404, "Resume not found.")
    return {"profile": profile, "resume": resume}


def _owned_entry(type_, current):
    return {
        "type": type_,
        "profileId": current["profile"]["publicId"],
        "resumeId": current["resume"]["publicId"],
        "storageKey": current["resume"]["storageKey"],
        "revision": current["profile"]["revision"],
    }


def create_resume_workflow():
    previews = TokenCache()
    drafts = TokenCache()
    running_providers = 0

    def preview(current, signal=None):
        resume = current["resume"]
        profile = current["profile"]
        if resume.get("contentType") not in (PDF_MIME, DOCX_MIME):
            fail(415, "Unsupported resume format.")
        files = get_resumes()
        try:
            data = files["read"](resume["storageKey"])
        except FileNotFoundError:
            fail(404, "Resume file not found.")
        if len(data) != resume.get("sizeBytes"):
            fail(422, "Stored resume is invalid.")
        result = extract_document(data, resume["contentType"])
        readiness = get_ai_service()["readiness"]()
        provider = readiness.get("provider")
        model = readiness.get("model")
        created = previews.create(
            {
                **_owned_entry("preview", current),
                "provider": provider,
                "model": model,
                "text": result["text"],
                "warnings": result["warnings"],
            },
            TEN_MINUTES,
        )
        return {
            "resumeId": resume["publicId"],
            "revision": profile["revision"],
            "mode": "preview",
            "previewToken": created["token"],
            "expiresAt": created["expiresAt"],
            "provider": provider,
            "model": model,
            "configuration": readiness.get("state"),
            "text": result["text"],
            "warnings": result["warnings"],
            "consentRequired": True,
            "textLimit": TEXT_LIMIT,
        }

    def generate(current, input, signal=None):
        nonlocal running_providers
        if input.get("consent") is not True:
            fail(403, "Explicit processing consent is required.")
        ai = get_ai_service()
        readiness = ai["readiness"]()
        if readiness.get("state") != "configured":
            raise AiError("AI_CONFIGURATION")
        approved = previews.get(input.get("previewToken"), "preview", current)
        if current["profile"]["revision"] != approved["revision"]:
            fail(412, "Profile revision is stale.")
        if (
            readiness.get("provider") != approved.get("provider")
            or readiness.get("model") != approved.get("model")
        ):
            fail(409, "Provider configuration changed. Preview the resume again.")
        text = _permitted_text(approved["text"], input.get("permittedText", _MISSING))
        files = get_resumes()
        if not files["exists"](current["resume"]["storageKey"]):
            fail(404, "Resume file not found.")
        previews.get(input.get("previewToken"), "preview", current)
        if running_providers >= 2:
            fail(429, "Resume extraction is busy.")
        if signal is not None and getattr(signal, "is_set", lambda: False)():
            raise AiError("AI_CANCELLED")
        previews.remove(input.get("previewToken"))
        running_providers += 1
        try:
            generated = ai["generate"](
                {
                    **extraction_prompt(text),
                    "signal": signal,
                    "authorization": {
                        "consent": True,
                        "provider": approved.get("provider"),
                        "model": approved.get("model"),
                    },
                }
            )
        finally:
            running_providers -= 1
        refreshed = _context(current["resume"]["publicId"])
        if (
            refreshed["profile"]["publicId"] != approved.get("profileId")
            or refreshed["resume"]["storageKey"] != approved.get("storageKey")
            or refreshed["profile"]["revision"] != approved.get("revision")
        ):
            fail(412, "Profile revision changed during extraction.")
        records = snapshot_records(refreshed["profile"])
        parsed = parse_draft(generated["json"], text, refreshed["profile"], records)
        created = drafts.create(
            {**_owned_entry("draft", refreshed), "extracted": parsed["extracted"]},
            3 * TEN_MINUTES,
        )
        warnings = list(dict.fromkeys([*approved.get("warnings", []), *parsed["warnings"]]))
        return {
            "resumeId": refreshed["resume"]["publicId"],
            "revision": refreshed["profile"]["revision"],
            "draftToken": created["token"],
            "expiresAt": created["expiresAt"],
            "extracted": parsed["extracted"],
            "warnings": warnings,
        }

    def parse(resume_id, input, signal=None):
        mode = input.get("mode") if isinstance(input, dict) else None
        if mode == "preview":
            validate_keys(input, ["mode"], 400)
            return preview(_context(resume_id), signal)
        if mode != "generate":
            fail(400, "Choose preview or generate mode.")
        validate_keys(input, ["mode", "previewToken", "consent", "permittedText"], 400)
        return generate(_context(resume_id), input, signal)

    def apply(resume_id, input, revision):
        validate_keys(
            input,
            ["draftToken", "approve", "approvals", "autoFillEmptyBasics", "rejectedIds"],
            400,
        )
        if input.get("approve") is not True:
            fail(403, "Explicit import approval is required.")
        approvals = input.get("approvals", [])
        auto_fill_empty_basics = input.get("autoFillEmptyBasics", False)
        rejected_ids = input.get("rejectedIds", [])
        if (
            not isinstance(approvals, list)
            or len(approvals) > 120
            or not isinstance(rejected_ids, list)
            or len(rejected_ids) > 120
            or not isinstance(auto_fill_empty_basics, bool)
            or (not approvals and not auto_fill_empty_basics)
        ):
            fail(422, "Select resume data to import.")
        current = _context(resume_id)
        draft = drafts.get(input.get("draftToken"), "draft", current)
        receipt_key = _fingerprint(input, revision)
        if draft.get("receipt"):
            if draft.get("receiptKey") != receipt_key:
                fail(409, "Draft was already applied with another selection.")
            return draft["receipt"]
        if draft.get("busy"):
            fail(409, "Draft import is already in progress.")
        if (
            current["profile"]["revision"] != revision
            or draft.get("revision") != revision
        ):
            fail(412, "Profile revision is stale.")
        candidate_ids = {
            row["id"]
            for rows in draft["extracted"].values()
            for row in rows
        }
        if (
            len(set(rejected_ids)) != len(rejected_ids)
            or any(identifier not in candidate_ids for identifier in rejected_ids)
            or any(
                isinstance(row, dict) and row.get("id") in rejected_ids
                for row in approvals
            )
        ):
            fail(400, "Invalid rejected candidate selection.")
        ignored = set(rejected_ids)
        draft["busy"] = True
        try:
            records = snapshot_records(current["profile"])
            selected = {
                "extracted": {
                    section: [row for row in rows if row["id"] not in ignored]
                    for section, rows in draft["extracted"].items()
                }
            }
            result = approved_changes(
                current["profile"],
                selected,
                approvals,
                auto_fill_empty_basics,
                records,
            )
            basics = result["basics"]
            grouped = result["grouped"]
            if grouped["projects"]:
                existing = to_public(current["profile"]).get("projects") or []
                if len(existing) + len(grouped["projects"]) > 50:
                    fail(422, "Approved projects exceed the profile limit.")
                basics["projects"] = [*existing, *grouped["projects"]]
            counts = {
                "basic": len([key for key in basics if key != "projects"]),
                **{section: len(rows) for section, rows in grouped.items()},
            }
            version = revision
            if any(counts.values()):
                def work(ops, next_revision):
                    if not any(
                        row.get("publicId") == resume_id
                        and row.get("storageKey") == current["resume"]["storageKey"]
                        for row in ops.list_resumes()
                    ):
                        fail(404, "Resume not found.")
                    if basics:
                        ops.update_profile(basics)
                    for section, model in MODELS_BY_SECTION.items():
                        for record in grouped[section]:
                            ops.create(model, record)
                    return next_revision

                version = repository.with_profile_write(
                    current["profile"]["publicId"], work, revision=revision
                )
            receipt = {
                "resumeId": resume_id,
                "revision": version,
                "imported": counts,
                "duplicatesSkipped": result["duplicatesSkipped"],
            }
            draft["receipt"] = receipt
            draft["receiptKey"] = receipt_key
            draft.pop("extracted", None)
            return receipt
        finally:
            draft["busy"] = False

    return {"parse": parse, "apply": apply}
