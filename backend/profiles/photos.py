"""Profile photo validation and managed private storage."""
from __future__ import annotations

from io import BytesIO

from PIL import Image

from core.config import get_config
from core.exceptions import fail
from core.storage import initialize_managed_files

MAX_PHOTO_BYTES = 5 * 1024 * 1024
MAX_PHOTO_PIXELS = 16_000_000
MIME_BY_FORMAT = {"JPEG": "image/jpeg", "PNG": "image/png"}

_photos = None


def initialize_photos(config):
    global _photos
    from core.mongo import get_state

    def is_referenced(key: str) -> bool:
        return bool(
            get_state()
            .collection("UserProfile")
            .find_one({"photo.storageKey": key}, {"_id": 1})
        )

    _photos = initialize_managed_files(
        config, "photos", is_referenced, MAX_PHOTO_BYTES
    )
    return _photos


def get_photos():
    if _photos is None:
        initialize_photos(get_config())
    return _photos


def parse_photo(request) -> dict:
    upload = request.FILES.get("photo")
    if upload is None:
        fail(400, "A nonempty photo is required.")
    if upload.size == 0:
        fail(400, "A nonempty photo is required.")
    if upload.size > MAX_PHOTO_BYTES:
        fail(413, "Photo is too large.")
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type not in MIME_BY_FORMAT.values():
        fail(415, "Unsupported photo type.")
    data = upload.read()
    try:
        with Image.open(BytesIO(data)) as image:
            image.verify()
        with Image.open(BytesIO(data)) as image:
            if image.format is None or MIME_BY_FORMAT.get(image.format) != content_type:
                raise ValueError("format")
            width, height = image.size
            if width > 8192 or height > 8192 or width * height > MAX_PHOTO_PIXELS:
                raise ValueError("dimensions")
            image.load()
    except Exception:
        fail(
            422,
            "Photo content is invalid or does not match its declared type.",
        )
    return {"bytes": data, "contentType": content_type, "size": len(data)}
