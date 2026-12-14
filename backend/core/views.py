"""Core health and readiness views."""
from __future__ import annotations

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from core.exceptions import ApiError
from core.mongo import database_ready, get_state
from core.responses import respond


class EnvelopeAPIView(APIView):
    """Return the shared response envelope for every DRF view."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def _allowed_methods(self):
        allowed = []
        for method in ("get", "post", "put", "delete", "patch"):
            if hasattr(self, method):
                allowed.append(method.upper())
                if method == "get":
                    allowed.append("HEAD")
        allowed.append("OPTIONS")
        return ", ".join(allowed)

    def http_method_not_allowed(self, request, *args, **kwargs):
        return respond(
            status.HTTP_405_METHOD_NOT_ALLOWED,
            "Method not allowed.",
            headers={"Allow": self._allowed_methods()},
        )

    def head(self, request, *args, **kwargs):
        if not hasattr(self, "get"):
            return self.http_method_not_allowed(request, *args, **kwargs)
        return self.get(request, *args, **kwargs)

    def options(self, request, *args, **kwargs):
        return self.http_method_not_allowed(request, *args, **kwargs)


class HealthView(EnvelopeAPIView):
    def get(self, request):
        return respond(status.HTTP_200_OK, "Backend is running.")


class ReadyView(EnvelopeAPIView):
    def get(self, request):
        try:
            state = get_state()
            ready = database_ready(state)
        except Exception:
            ready = False
        if ready:
            return respond(status.HTTP_200_OK, "Database is ready.", {"database": "ready"})
        return respond(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Database is unavailable.",
            {"database": "unavailable"},
        )
