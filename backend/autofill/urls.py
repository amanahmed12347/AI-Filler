"""Autofill API routes."""
from django.urls import path

from autofill.views import AutofillAnalyzeView, AutofillHealthView

urlpatterns = [
    path("health", AutofillHealthView.as_view()),
    path("analyze", AutofillAnalyzeView.as_view()),
]
