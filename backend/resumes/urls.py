"""Resume API routes."""
from django.urls import path

from resumes.views import (
    ResumeApplyView,
    ResumeDetailView,
    ResumeDownloadView,
    ResumeListCreateView,
    ResumeParseView,
    ResumePrimaryView,
)

urlpatterns = [
    path("", ResumeListCreateView.as_view()),
    path("<int:pk>/download", ResumeDownloadView.as_view()),
    path("<int:pk>/primary", ResumePrimaryView.as_view()),
    path("<int:pk>/parse", ResumeParseView.as_view()),
    path("<int:pk>/apply-extracted-data", ResumeApplyView.as_view()),
    path("<int:pk>", ResumeDetailView.as_view()),
]
