"""Autofill health and field-analysis API views."""
from __future__ import annotations

from django.conf import settings

from ai.errors import AiError
from ai.service import get_ai_service
from autofill.context import build_context
from autofill.fields import validate_analysis
from autofill.mappings import build_prompt, local_mapping, parse_mappings, unavailable
from core.api import is_direct_extension, json_body, origin
from core.exceptions import fail
from core.responses import respond
from core.views import EnvelopeAPIView


class AutofillHealthView(EnvelopeAPIView):
    def get(self, request):
        readiness = get_ai_service()["readiness"]()
        data = {
            "available": True,
            "configuration": readiness.get("state"),
            "provider": readiness.get("provider"),
            "model": readiness.get("model"),
        }
        if readiness.get("priority"):
            data["priority"] = readiness["priority"]
            data["localMatching"] = True
        return respond(200, "Autofill configuration checked.", data)


class AutofillAnalyzeView(EnvelopeAPIView):
    def post(self, request):
        extension = is_direct_extension(request)
        if origin(request) != settings.CONFIG.frontend_origin and not extension:
            fail(403, "Request origin is not allowed.")
        body = json_body(request)
        authorization = body.get("authorization")
        if extension and "authorization" in body and (
            not isinstance(authorization, dict) or authorization.get("consent") is not True
        ):
            fail(403, "Explicit provider authorization is required.")
        validated = validate_analysis(body)
        fields = validated["fields"]
        authorization = validated["authorization"]
        items = build_context(fields)
        local = {item["field"]["fieldId"]: local_mapping(item) for item in items}
        pending = [item for item in items if local.get(item["field"]["fieldId"]) is None]

        ai = get_ai_service()
        provider = None
        provider_error = None
        readiness = (
            ai["readiness"]()
            if pending and isinstance(authorization, dict) and authorization.get("consent") is True
            else None
        )
        if readiness and readiness.get("priority") and readiness.get("state") != "configured":
            provider_error = "AI_CONFIGURATION"
        elif readiness:
            if readiness.get("state") != "configured":
                fail(503, "AI provider configuration is unavailable.")
            if (
                readiness.get("provider") != authorization.get("provider")
                or readiness.get("model") != authorization.get("model")
            ):
                fail(403, "Authorize the selected autofill provider and model.")
            try:
                response = ai["generate"](
                    {**build_prompt(pending), "authorization": authorization}
                )
                for field_id, mapping in parse_mappings(response["json"], pending).items():
                    local[field_id] = mapping
                provider = response.get("provider") or readiness.get("provider")
                provider_error = response.get("primaryError")
            except AiError as error:
                if not readiness.get("priority") or error.code == "AI_CANCELLED":
                    fail(error.status, str(error))
                provider_error = error.code

        selected = []
        for field in fields:
            mapping = local.get(field["fieldId"])
            if mapping is None:
                if provider:
                    note = "The provider returned no mapping for this field."
                elif provider_error:
                    note = "External AI was unavailable for this request."
                elif any(item["field"]["fieldId"] == field["fieldId"] for item in pending):
                    note = "No exact saved-field mapping. Authorize AI review or complete the saved value."
                else:
                    note = "No permitted saved information was available."
                mapping = unavailable(field, "NOT_AVAILABLE", note)
            selected.append(mapping)
        data = {"mappings": selected, "provider": provider}
        if provider_error:
            data["providerError"] = provider_error
        return respond(200, "Autofill analysis completed.", data)
