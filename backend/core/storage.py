"""Managed file factories for photo and resume storage."""
from __future__ import annotations

from core.files import create_private_files


def initialize_managed_files(config, kind: str, is_referenced, limit: int | None = None):
    """Create a scoped private storage facade bound to a reference check."""
    storage = create_private_files(config, kind)
    storage["reconcile"](is_referenced)
    return {
        "store": storage["store"],
        "read": lambda key: storage["read"](key, limit if limit is not None else 10 * 1024 * 1024),
        "exists": storage["exists"],
        "cleanup": lambda key: storage["cleanup"](key, is_referenced),
        "reconcile": lambda: storage["reconcile"](is_referenced),
    }
