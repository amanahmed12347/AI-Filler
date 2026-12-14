"""Profile, section, preference and photo API views."""
from __future__ import annotations

from django.http import HttpResponse
from rest_framework import status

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
from core.responses import respond, send
from core.serialization import (
    profile_availability_etag,
    to_private_preference,
    to_public,
)
from core.views import EnvelopeAPIView
from profiles import serializers
from profiles.photos import get_photos, parse_photo

SECTIONS = {
    "education": "Education",
    "experience": "WorkExperience",
    "skills": "Skill",
    "certifications": "Certification",
}
RESERVED = {"job-preferences", "ethnicity-preference", "photo"}
PREFERENCE_KEYS = serializers.JOB_PREFERENCE_KEYS


class ProfileView(EnvelopeAPIView):
    def get(self, request):
        query = request.query_params
        if query.get("projection") == "availability" and len(query) == 1:
            owner = repository.get_owner(
                {"_id": 1, "publicId": 1, "revision": 1}
            )
            headers = None
            if owner:
                headers = {"ETag": f'"{profile_availability_etag(owner)}"'}
            return respond(
                200,
                "Profile availability checked.",
                {"available": bool(owner)},
                headers=headers,
            )
        if query.get("projection") == "extension":
            fail(403, "Projection is not allowed.")
        if query:
            fail(400, "Unexpected query parameter.")
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        return send(
            200, "Profile retrieved.", to_public(owner), owner.get("revision", 0)
        )

    def post(self, request):
        require_local_origin(request)
        try:
            profile = repository.create_profile(json_body(request))
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            201,
            "Profile created.",
            to_public(profile),
            profile.get("revision", 0),
        )


class SectionView(EnvelopeAPIView):
    kind = ""

    def get(self, request):
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        records = repository.list_owned(self.kind, owner["publicId"])
        return send(
            200,
            "Records retrieved.",
            [to_public(record) for record in records],
            owner.get("revision", 0),
        )

    def post(self, request):
        require_local_origin(request)
        fields = json_body(request)
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            return {"record": ops.create(self.kind, fields), "version": version}

        try:
            result = repository.with_profile_write(owner["publicId"], work)
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            201,
            "Record created.",
            to_public(result["record"]),
            result["version"],
        )


class SectionDetailView(EnvelopeAPIView):
    kind = ""

    def put(self, request, pk):
        require_local_origin(request)
        record_id = parse_public_id(pk)
        expected = parse_revision(request)
        fields = json_body(request)
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            return {
                "record": ops.update(self.kind, record_id, fields),
                "version": version,
            }

        try:
            result = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            200,
            "Record updated.",
            to_public(result["record"]),
            result["version"],
        )

    def delete(self, request, pk):
        require_local_origin(request)
        record_id = parse_public_id(pk)
        expected = parse_revision(request)
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            ops.remove(self.kind, record_id)
            return version

        try:
            version = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)
        return send(200, "Record deleted.", {"id": record_id}, version)


class ProfileDetailView(EnvelopeAPIView):
    def put(self, request, pk):
        require_local_origin(request)
        profile_id = parse_public_id(pk)
        expected = parse_revision(request)
        fields = json_body(request)
        try:
            profile = repository.with_profile_write(
                profile_id,
                lambda ops, version: ops.update_profile(fields),
                revision=expected,
            )
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            200,
            "Profile updated.",
            to_public(profile),
            profile.get("revision", 0),
        )

    def delete(self, request, pk):
        require_local_origin(request)
        profile_id = parse_public_id(pk)
        expected = parse_revision(request)

        def work(ops, version):
            photo_key = ops.photo_key()
            resume_keys = [row.get("storageKey") for row in ops.list_resumes()]
            ops.delete_profile_metadata()
            return {
                "version": version,
                "photoKey": photo_key,
                "resumeKeys": resume_keys,
            }

        try:
            result = repository.with_profile_write(
                profile_id, work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)

        from resumes.storage import get_resumes

        cleaned = True
        try:
            photos = get_photos()
            resumes = get_resumes()
            cleaned = bool(photos["cleanup"](result["photoKey"]))
            for key in result["resumeKeys"]:
                cleaned = bool(resumes["cleanup"](key)) and cleaned
        except Exception:
            cleaned = False
        message = (
            "Profile and related database records deleted."
            if cleaned
            else "Profile and related database records deleted. Private file cleanup is pending."
        )
        return send(200, message, {"id": profile_id}, result["version"])


class JobPreferencesView(EnvelopeAPIView):
    def get(self, request):
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        document = get_state().collection("JobPreferences").find_one(
            {"profileId": owner["_id"]}
        )
        data = (
            to_public(document)
            if document
            else {
                "desiredJobTitles": [],
                "employmentTypes": [],
                "workModes": [],
                "preferredLocations": [],
            }
        )
        return send(
            200,
            "Job preferences retrieved.",
            data,
            owner.get("revision", 0),
        )

    def put(self, request):
        require_local_origin(request)
        expected = parse_revision(request)
        fields = json_body(request)
        serializers.check_keys(fields, "JobPreferences")
        if fields.get("salary") is not None:
            serializers.check_keys(fields["salary"], "salary")
        if isinstance(fields.get("preferredLocations"), list):
            for row in fields["preferredLocations"]:
                serializers.check_keys(row, "preferredLocation")
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            return {
                "document": ops.update_job_preferences(fields),
                "version": version,
            }

        try:
            result = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            200,
            "Job preferences saved.",
            to_public(result["document"]),
            result["version"],
        )


class PrivatePreferenceView(EnvelopeAPIView):
    def _authorized(self, request) -> bool:
        from core.api import origin
        from django.conf import settings

        expected = settings.CONFIG.frontend_origin
        referer = request.META.get("HTTP_REFERER") or ""
        return origin(request) == expected or (
            request.META.get("HTTP_SEC_FETCH_SITE") == "same-origin"
            and referer.startswith(expected + "/")
        )

    def get(self, request):
        if not self._authorized(request):
            fail(403, "Request origin is not allowed.")
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        document = get_state().collection("JobPreferences").find_one(
            {"profileId": owner["_id"]}
        )
        return send(
            200,
            "Private preference retrieved.",
            to_private_preference(document),
            owner.get("revision", 0),
        )

    def put(self, request):
        require_local_origin(request)
        expected = parse_revision(request)
        fields = serializers.clean_private_preference(json_body(request))
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            return {
                "document": ops.set_private_preference(fields),
                "version": version,
            }

        try:
            result = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)
        return send(
            200,
            "Private preference saved.",
            to_private_preference(result["document"]),
            result["version"],
        )


class PhotoView(EnvelopeAPIView):
    def post(self, request):
        require_local_origin(request)
        expected = parse_revision(request)
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        parsed = parse_photo(request)
        photos = get_photos()
        key = photos["store"](parsed["bytes"])
        try:
            def work(ops, version):
                previous = ops.photo_key()
                document = ops.set_photo(
                    {
                        "storageKey": key,
                        "contentType": parsed["contentType"],
                        "size": parsed["size"],
                        "updatedAt": repository._now(),
                    }
                )
                return {"previous": previous, "document": document, "version": version}

            result = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            photos["cleanup"](key)
            translate_repository_error(exc)
        removed = photos["cleanup"](result["previous"])
        message = (
            "Photo saved."
            if removed
            else "Photo saved. Previous file cleanup is pending."
        )
        return send(
            200,
            message,
            to_public(result["document"]).get("photo"),
            result["version"],
        )

    def get(self, request):
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")
        photo = owner.get("photo") or {}
        key = photo.get("storageKey")
        if not key:
            fail(404, "Photo not found.")
        try:
            data = get_photos()["read"](key)
        except FileNotFoundError:
            fail(404, "Photo file not found.")
        except Exception:
            fail(500, "Stored photo is invalid.")
        if len(data) != photo.get("size"):
            fail(500, "Stored photo is invalid.")
        response = HttpResponse(data, content_type=photo.get("contentType"))
        response["ETag"] = f'"{owner.get("revision", 0)}"'
        response["Content-Disposition"] = "inline"
        return response

    def delete(self, request):
        require_local_origin(request)
        expected = parse_revision(request)
        owner = repository.get_owner()
        if not owner:
            fail(404, "Profile not found.")

        def work(ops, version):
            key = ops.photo_key()
            if not key:
                fail(404, "Photo not found.")
            ops.set_photo(None)
            return {"key": key, "version": version}

        try:
            result = repository.with_profile_write(
                owner["publicId"], work, revision=expected
            )
        except Exception as exc:
            translate_repository_error(exc)
        removed = get_photos()["cleanup"](result["key"])
        message = (
            "Photo deleted."
            if removed
            else "Photo metadata cleared. File cleanup is pending."
        )
        return send(200, message, version=result["version"])
