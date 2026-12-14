"""URL configuration for the AI Filler API."""
from django.urls import include, path

from core.exceptions import not_found, server_error
from profiles.views import ProfileView

urlpatterns = [
    path("api/", include("core.urls")),
    path("api/profile", ProfileView.as_view()),
    path("api/profile/", include("profiles.urls")),
    path("api/resumes/", include("resumes.urls")),
    path("api/autofill/", include("autofill.urls")),
    path("api/agent/", include("assistant.urls")),
]

handler404 = not_found
handler500 = server_error
