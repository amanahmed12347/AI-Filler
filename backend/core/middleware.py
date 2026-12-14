"""Host, origin, CORS and browser-security middleware."""
from __future__ import annotations

from django.conf import settings

from core.responses import respond

_DIRECT_EXTENSION_PATHS = {"/api/autofill/analyze", "/api/agent/chat"}
_CORS_METHODS = "GET,HEAD,POST,PUT,DELETE"
_CORS_HEADERS = "Content-Type,If-Match"


class ApiSecurityMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        config = settings.CONFIG
        host = request.META.get("HTTP_HOST")
        if host is None:
            host = request.META.get("SERVER_NAME", "")
            port = request.META.get("SERVER_PORT")
            if port:
                host = f"{host}:{port}"

        hostname, separator, port_text = host.partition(":")
        hostname = hostname.lower()
        if "*" not in config.allowed_hosts:
            if (
                hostname not in config.allowed_hosts
                or not separator
                or not port_text.isdigit()
                or int(port_text) != config.port
            ):
                return self._finish(request, respond(403, "Request host is not allowed."))

        origin = request.META.get("HTTP_ORIGIN")
        direct_extension = (
            request.method == "POST"
            and request.path in _DIRECT_EXTENSION_PATHS
            and origin == config.extension_origin
        )
        if origin is not None and origin != config.frontend_origin and not direct_extension:
            return self._finish(request, respond(403, "Request origin is not allowed."))

        if (
            request.method == "OPTIONS"
            and origin == config.frontend_origin
            and request.META.get("HTTP_ACCESS_CONTROL_REQUEST_METHOD")
        ):
            response = respond(204, "OK")
            response.content = b""
            return self._finish(request, response)

        return self._finish(request, self.get_response(request))

    @staticmethod
    def _finish(request, response):
        config = settings.CONFIG
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["X-Frame-Options"] = "DENY"
        response["Referrer-Policy"] = "no-referrer"
        response["Vary"] = "Origin"
        origin = request.META.get("HTTP_ORIGIN")
        if origin == config.frontend_origin:
            response["Access-Control-Allow-Origin"] = config.frontend_origin
            response["Access-Control-Allow-Methods"] = _CORS_METHODS
            response["Access-Control-Allow-Headers"] = _CORS_HEADERS
            response["Access-Control-Expose-Headers"] = "ETag"
        return response
