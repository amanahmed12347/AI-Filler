"""Assistant API routes."""
from django.urls import path

from assistant.views import AssistantChatView, AssistantHealthView

urlpatterns = [
    path("health", AssistantHealthView.as_view()),
    path("chat", AssistantChatView.as_view()),
]
