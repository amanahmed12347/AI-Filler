"""ASGI entry point for the AI Filler API."""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "ai_filler.settings")

application = get_asgi_application()
