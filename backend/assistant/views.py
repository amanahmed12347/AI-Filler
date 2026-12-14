"""Assistant health and chat API views."""
from __future__ import annotations

from django.conf import settings

from ai.errors import AiError
from ai.service import get_ai_service
from assistant.chat import assistant_chat
from core.api import is_direct_extension, json_body, origin
from core.exceptions import fail
from core.responses import respond
from core.views import EnvelopeAPIView


class AssistantHealthView(EnvelopeAPIView):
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
        return respond(200, "Assistant configuration checked.", data)


class AssistantChatView(EnvelopeAPIView):
    def post(self, request):
        if origin(request) != settings.CONFIG.frontend_origin and not is_direct_extension(request):
            fail(403, "Request origin is not allowed.")
        body = json_body(request)
        try:
            result = assistant_chat(body)
        except AiError as error:
            fail(error.status, str(error))
        return respond(200, "Assistant response prepared.", result)
