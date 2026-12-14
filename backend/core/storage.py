"""Managed file factories for photo and resume storage."""
from __future__ import annotations


def initialize_managed_files(config, kind: str, is_referenced):
    from core.files import create_private_files

    storage = create_private_files(config, kind)
    storage["reconcile"](is_referenced)
    return storage
