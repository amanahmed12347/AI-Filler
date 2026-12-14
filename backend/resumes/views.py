"""Resume vault, download and extraction API views."""
from __future__ import annotations

from urllib.parse import quote

from django.http import HttpResponse
from rest_framework import status

from ai.errors import AiError
from core import repository
from core.api import (
    json_body,
    parse_public_id,
    parse_revision,
    require_local_origin,
    translate_repository_error,
)
from core.exceptions import fail
from core.mongo import get_state
from core.responses import send
from core.serialization import to_public
from core.views import EnvelopeAPIView
from resumes.extraction.workflow import create_resume_workflow
from resumes.format import parse_resume
from resumes.storage import get_resumes

_workflow = None


def get_workflow():
    global _workflow
    if _workflow is None:
        _workflow = create_resume_workflow()
    return _workflow


def _owner():
    profile = repository.get_owner()
    if not profile:
        fail(404, "Profile not found.")
    return profile


def _resume(owner, public_id):
    record = get_state().collection("Resume").find_one(
        {"profileId": owner["_id"], "publicId": public_id}
    )
    if not record:
        fail(404, "Resume not found.")
    return record


class ResumeListCreateView(EnvelopeAPIView):
    def get(self, request):
        profile = _owner()
        records = repository.list_owned("Resume", profile["publicId"])
        return send(
            200,
            "Resumes retrieved.",
            [to_public(record) for record in records],
            profile.get("revision", 0),
        )

    def post(self, request):
        require_local_origin(request)
        profile = _owner()
        parsed = parse_resume(request)
        metadata = {
            key: value for key, value in parsed.items() if key != "bytes"
        }
        files = get_resumes()
        key = files["store"](parsed["bytes"])
        try:
            def work(ops, version):
                existing = ops.list_resumes()
                return {
                    "record": ops.create(
                        "Resume",
                        {
                            **metadata,
                            "storageKey": key,
                            "isPrimary": len(existing) == 0,
                        },
                    ),
                    "version": version,
                }

            result = repository.with_profile_write(profile["publicId"], work)
        except Exception as exc:
            files["cleanup"](key)
            translate_repository_error(exc)
        return send(
            201,
            "Resume uploaded.",
            to_public(result["record"]),
            result["version"],
        )


class ResumeDownloadView(EnvelopeAPIView):
    def _download(self, request, pk, head=False):
        public_id = parse_public_id(pk)
        profile = _owner()
        record = _resume(profile, public_id)
        try:
            data = get_resumes()["read"](record["storageKey"])
        except FileNotFoundError:
            fail(404, "Resume file not found.")
        if len(data) != record.get("sizeBytes"):
            fail(500, "Stored resume is invalid.")
        response = HttpResponse(
            b"" if head else data, content_type=record["contentType"]
        )
        response["Content-Length"] = str(len(data))
        response["ETag"] = f'"{profile.get("revision", 0)}"'
        response["Content-Disposition"] = (
            "attachment; filename*=UTF-8''" + quote(record["originalFilename"], safe="")
        )
        return response

    def get(self, request, pk):
        return self._download(request, pk)

    def head(self, request, pk):
        return self._download(request, pk, head=True)


class ResumePrimaryView(EnvelopeAPIView):
    def put(self, request, pk):
        require_local_origin(request)
        public_id = parse_public_id(pk)
        profile = _owner()

        def work(ops, version):
            resumes = ops.list_resumes()
            target = next(
                (row for row in resumes if row.get("publicId") == public_id), None
            )
            if not target:
                fail(404, "Resume not found.")
            if target.get("isPrimary"):
                return {"record": target, "version": version}
            previous = next((row for row in resumes if row.get("isPrimary")), None)
            if previous:
                ops.update("Resume", previous["publicId"], {"isPrimary": False})
            return {
                "record": ops.update("Resume", public_id, {"isPrimary": True}),
                "version": version,
            }

        try:
            result = repository.with_profile_write(profile["publicId"], work)
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            200,
            "Primary resume selected.",
            to_public(result["record"]),
            result["version"],
        )


class ResumeDetailView(EnvelopeAPIView):
    def delete(self, request, pk):
        require_local_origin(request)
        public_id = parse_public_id(pk)
        profile = _owner()

        def work(ops, version):
            resumes = ops.list_resumes()
            removed = next(
                (row for row in resumes if row.get("publicId") == public_id), None
            )
            if not removed:
                fail(404, "Resume not found.")
            ops.remove("Resume", public_id)
            if removed.get("isPrimary"):
                following = next(
                    (
                        row
                        for row in resumes
                        if row.get("publicId") != public_id
                    ),
                    None,
                )
                if following:
                    ops.update(
                        "Resume", following["publicId"], {"isPrimary": True}
                    )
            return {"key": removed.get("storageKey"), "version": version}

        try:
            result = repository.with_profile_write(profile["publicId"], work)
        except Exception as exc:
            translate_repository_error(exc)
        cleaned = get_resumes()["cleanup"](result["key"])
        message = (
            "Resume deleted."
            if cleaned
            else "Resume metadata deleted. File cleanup is pending."
        )
        return send(200, message, {"id": public_id}, result["version"])


class ResumeParseView(EnvelopeAPIView):
    def post(self, request, pk):
        require_local_origin(request)
        public_id = parse_public_id(pk)
        body = json_body(request)
        try:
            result = get_workflow()["parse"](public_id, body)
        except AiError as error:
            fail(error.status, str(error))
        message = (
            "Resume preview prepared."
            if result.get("mode") == "preview"
            else "Resume draft prepared."
        )
        return send(200, message, result, result["revision"])


class ResumeApplyView(EnvelopeAPIView):
    def post(self, request, pk):
        require_local_origin(request)
        public_id = parse_public_id(pk)
        revision = parse_revision(request)
        body = json_body(request)
        result = get_workflow()["apply"](public_id, body, revision)
        return send(
            200,
            "Approved resume data processed.",
            result,
            result["revision"],
        )
