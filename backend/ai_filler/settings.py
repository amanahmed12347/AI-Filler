"""Django settings for the AI Filler API."""
import os

from core.config import read_config

CONFIG = read_config()

SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "local-ai-filler-development-key-change-me",
)
DEBUG = CONFIG.environment != "production"
ALLOWED_HOSTS = ["*"]
APPEND_SLASH = False

INSTALLED_APPS = [
    "rest_framework",
    "core",
    "profiles",
    "resumes",
    "autofill",
    "assistant",
]

MIDDLEWARE = [
    "core.middleware.ApiSecurityMiddleware",
]

ROOT_URLCONF = "ai_filler.urls"
TEMPLATES = []
WSGI_APPLICATION = "ai_filler.wsgi.application"
ASGI_APPLICATION = "ai_filler.asgi.application"

# Business data lives in MongoDB and is accessed through the repository layer.
DATABASES = {}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
        "rest_framework.parsers.FormParser",
    ],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "core.exceptions.api_exception_handler",
    "UNAUTHENTICATED_USER": None,
}

DATA_UPLOAD_MAX_MEMORY_SIZE = 32 * 1024
DATA_UPLOAD_MAX_NUMBER_FIELDS = 100
FILE_UPLOAD_MAX_MEMORY_SIZE = 32 * 1024
FILE_UPLOAD_PERMISSIONS = 0o600

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = False
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
