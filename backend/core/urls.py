"""Core API routes."""
from django.urls import path

from core.views import HealthView, ReadyView

urlpatterns = [
    path("health", HealthView.as_view()),
    path("ready", ReadyView.as_view()),
]
