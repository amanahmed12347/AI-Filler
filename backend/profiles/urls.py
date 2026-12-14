"""Profile API routes."""
from django.urls import path

from profiles.views import (
    JobPreferencesView,
    PhotoView,
    PrivatePreferenceView,
    ProfileDetailView,
    ProfileView,
    SectionDetailView,
    SectionView,
)

urlpatterns = [
    path("", ProfileView.as_view()),
    path("job-preferences", JobPreferencesView.as_view()),
    path("ethnicity-preference", PrivatePreferenceView.as_view()),
    path("photo", PhotoView.as_view()),
    path("education", SectionView.as_view(kind="Education")),
    path("education/<int:pk>", SectionDetailView.as_view(kind="Education")),
    path("experience", SectionView.as_view(kind="WorkExperience")),
    path("experience/<int:pk>", SectionDetailView.as_view(kind="WorkExperience")),
    path("skills", SectionView.as_view(kind="Skill")),
    path("skills/<int:pk>", SectionDetailView.as_view(kind="Skill")),
    path("certifications", SectionView.as_view(kind="Certification")),
    path("certifications/<int:pk>", SectionDetailView.as_view(kind="Certification")),
    path("<int:pk>", ProfileDetailView.as_view()),
]
