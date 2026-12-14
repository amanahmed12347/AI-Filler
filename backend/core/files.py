"""Secure private file storage for photos and resume documents."""
from __future__ import annotations

import hashlib
import os
import re
import stat
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

_KEY_PATTERN = re.compile(r"^[a-f0-9]{32}$")
_STAGE_PATTERN = re.compile(r"^[a-f0-9]{32}\.tmp$")
_ONE_HOUR = 60 * 60 * 1000


def storage_scope(config) -> str:
    parsed = urlparse(config.mongo_uri)
    value = f"{parsed.netloc}{parsed.path}".encode("utf-8")
    return hashlib.sha256(value).hexdigest()[:24]


def create_private_files(config, kind: str):
    root = Path(config.storage_dir) / storage_scope(config) / kind

    def ensure_directory(directory: Path) -> None:
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        info = os.lstat(directory)
        if not stat.S_ISDIR(info.st_mode) or stat.S_ISLNK(info.st_mode):
            raise RuntimeError("Unsafe storage directory.")

    def locate(name: str) -> Path:
        if not _KEY_PATTERN.fullmatch(name) and not _STAGE_PATTERN.fullmatch(name):
            raise RuntimeError("Invalid storage identifier.")
        return root / name

    def stat_file(path: Path) -> os.stat_result:
        info = os.lstat(path)
        if not stat.S_ISREG(info.st_mode) or stat.S_ISLNK(info.st_mode) or info.st_nlink != 1:
            raise RuntimeError("Unsafe stored file.")
        return info

    def remove(key: str) -> bool:
        path = locate(key)
        try:
            stat_file(path)
            os.unlink(path)
            return True
        except FileNotFoundError:
            return False
        except OSError:
            return False

    def create(data: bytes) -> str:
        key = uuid.uuid4().hex
        temporary = locate(key + ".tmp")
        destination = locate(key)
        with open(temporary, "xb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temporary, 0o600)
        os.rename(temporary, destination)
        return key

    def read(key: str, max_bytes: int) -> bytes:
        path = locate(key)
        before = stat_file(path)
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
        descriptor = os.open(path, flags)
        try:
            opened = os.fstat(descriptor)
            if opened.st_ino != before.st_ino or opened.st_dev != before.st_dev:
                raise RuntimeError("Unsafe stored file.")
            if not stat.S_ISREG(opened.st_mode) or opened.st_size > max_bytes:
                raise RuntimeError("Unsafe stored file.")
            chunks = []
            remaining = opened.st_size
            while remaining:
                chunk = os.read(descriptor, min(65536, remaining))
                if not chunk:
                    raise RuntimeError("Stored file is incomplete.")
                chunks.append(chunk)
                remaining -= len(chunk)
            return b"".join(chunks)
        finally:
            os.close(descriptor)

    def exists(key: str) -> bool:
        try:
            stat_file(locate(key))
            return True
        except FileNotFoundError:
            return False
        except OSError:
            return False

    def cleanup(key: str | None, is_referenced) -> bool:
        if not key:
            return True
        if not is_referenced(key):
            remove(key)
        return True

    def reconcile(is_referenced) -> None:
        for path in root.iterdir():
            name = path.name
            if not (_KEY_PATTERN.fullmatch(name) or _STAGE_PATTERN.fullmatch(name)):
                continue
            try:
                info = stat_file(path)
            except (FileNotFoundError, OSError):
                continue
            if time.time() - info.st_mtime >= _ONE_HOUR:
                if _STAGE_PATTERN.fullmatch(name) or not is_referenced(name):
                    remove(name)

    ensure_directory(root)
    return {
        "store": create,
        "read": read,
        "exists": exists,
        "cleanup": cleanup,
        "reconcile": reconcile,
    }
