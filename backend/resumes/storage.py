"""Managed storage for uploaded resume documents."""
from __future__ import annotations

from core.config import get_config
from core.storage import initialize_managed_files

MAX_RESUME_BYTES = 10 * 1024 * 1024

_resumes = None


def initialize_resumes(config):
    global _resumes
    from core.mongo import get_state

    def is_referenced(key: str) -> bool:
        return bool(
            get_state().collection("Resume").find_one({"storageKey": key}, {"_id": 1})
        )

    _resumes = initialize_managed_files(
        config, "resumes", is_referenced, MAX_RESUME_BYTES
    )
    return _resumes


def get_resumes():
    if _resumes is None:
        initialize_resumes(get_config())
    return _resumes
