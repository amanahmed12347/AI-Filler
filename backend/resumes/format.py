"""Resume upload parsing and PDF/DOCX structure validation."""
from __future__ import annotations

import io
import re
import zipfile
from pathlib import PurePosixPath

from pypdf import PdfReader

from core.exceptions import fail

PDF_MIME = "application/pdf"
DOCX_MIME = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)
MAX_RESUME_BYTES = 10 * 1024 * 1024
MAX_ENTRIES = 512
MAX_ENTRY_BYTES = 16 * 1024 * 1024
MAX_EXPANDED_BYTES = 64 * 1024 * 1024
MAIN_TYPE = (
    "application/vnd.openxmlformats-officedocument."
    "wordprocessingml.document.main+xml"
)
CONTENT_NAMESPACE = "http://schemas.openxmlformats.org/package/2006/content-types"
RELATIONSHIPS_NAMESPACE = (
    "http://schemas.openxmlformats.org/package/2006/relationships"
)
WORD_NAMESPACES = {
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "http://purl.oclc.org/ooxml/wordprocessingml/main",
}
MAIN_RELATIONSHIPS = {
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
    "http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument",
}
_ENTITIES = re.compile(rb"<!(?:DOCTYPE|ENTITY)", re.IGNORECASE)
_UNSAFE_NAME = re.compile(r"[\x00-\x1f\x7f:\\]")
_PDF_HEADER = re.compile(rb"^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)")


class InvalidDocument(ValueError):
    pass


def _invalid():
    return InvalidDocument("Invalid document structure.")


def validate_pdf(data: bytes) -> None:
    if not _PDF_HEADER.match(data) or b"/Encrypt" in data:
        raise _invalid()
    try:
        reader = PdfReader(io.BytesIO(data), strict=False)
        if reader.is_encrypted:
            raise _invalid()
        pages = len(reader.pages)
        if pages < 1 or pages > 100:
            raise _invalid()
    except InvalidDocument:
        raise
    except Exception as exc:
        raise _invalid() from exc


def _local(tag: str) -> tuple[str, str]:
    if tag.startswith("{"):
        namespace, _, name = tag[1:].partition("}")
        return namespace, name
    return "", tag


def _verify_xml(name: str, data: bytes) -> None:
    if _ENTITIES.search(data):
        raise _invalid()
    try:
        import xml.etree.ElementTree as ET

        root = None
        depth = 0
        matched = False
        for event, element in ET.iterparse(io.BytesIO(data), events=("start", "end")):
            if event == "start":
                depth += 1
                if depth > 128:
                    raise _invalid()
                namespace, local = _local(element.tag)
                if depth == 1:
                    root = (namespace, local)
                if depth == 2:
                    if name == "[Content_Types].xml":
                        if (
                            local == "Override"
                            and namespace == CONTENT_NAMESPACE
                            and element.get("PartName") == "/word/document.xml"
                            and element.get("ContentType") == MAIN_TYPE
                        ):
                            matched = True
                    elif name == "_rels/.rels":
                        if (
                            local == "Relationship"
                            and namespace == RELATIONSHIPS_NAMESPACE
                            and element.get("Type") in MAIN_RELATIONSHIPS
                            and element.get("Target")
                            in ("word/document.xml", "/word/document.xml")
                            and element.get("TargetMode") in (None, "Internal")
                        ):
                            matched = True
                    elif local == "body" and namespace in WORD_NAMESPACES:
                        matched = True
            else:
                depth -= 1
    except InvalidDocument:
        raise
    except Exception as exc:
        raise _invalid() from exc
    expected = {
        "[Content_Types].xml": (
            CONTENT_NAMESPACE,
            "Types",
        ),
        "_rels/.rels": (
            RELATIONSHIPS_NAMESPACE,
            "Relationships",
        ),
    }.get(name, (None, "document"))
    if root is None or root[1] != expected[1] or (
        expected[0] is not None and root[0] != expected[0]
    ):
        if name == "word/document.xml" and root and root[0] not in WORD_NAMESPACES:
            raise _invalid()
        elif name != "word/document.xml":
            raise _invalid()
    if not matched:
        raise _invalid()


def validate_docx(data: bytes) -> None:
    if len(data) < 4 or data[:4] != b"PK\x03\x04":
        raise _invalid()
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except Exception as exc:
        raise _invalid() from exc
    required = {"[Content_Types].xml", "_rels/.rels", "word/document.xml"}
    seen: set[str] = set()
    expanded = 0
    try:
        infos = archive.infolist()
        if len(infos) > MAX_ENTRIES:
            raise _invalid()
        for info in infos:
            name = info.filename
            folded = name.casefold()
            directory = name.endswith("/")
            segments = (name[:-1] if directory else name).split("/")
            if (
                folded in seen
                or _UNSAFE_NAME.search(name)
                or any(part in ("", ".", "..") for part in segments)
                or re.search(r"(?:^|/)vbaProject\.bin$", name, re.IGNORECASE)
                or ((info.external_attr >> 16) & 0o170000) == 0o120000
                or (info.flag_bits & 1)
                or info.file_size > MAX_ENTRY_BYTES
            ):
                raise _invalid()
            seen.add(folded)
            expanded += info.file_size
            if expanded > MAX_EXPANDED_BYTES:
                raise _invalid()
            if directory and info.file_size != 0:
                raise _invalid()
            if info.CRC == 0 and info.file_size:
                pass
            payload = archive.read(info)
            if len(payload) != info.file_size or (zipfile.crc32(payload) & 0xFFFFFFFF) != info.CRC:
                raise _invalid()
            if name in required:
                _verify_xml(name, payload)
                required.discard(name)
        if required:
            raise _invalid()
    except InvalidDocument:
        raise
    except Exception as exc:
        raise _invalid() from exc
    finally:
        archive.close()


def validate_resume_content(data: bytes, content_type: str) -> None:
    if content_type == PDF_MIME:
        validate_pdf(data)
    elif content_type == DOCX_MIME:
        validate_docx(data)
    else:
        raise _invalid()


def display_filename(value: str) -> str:
    filename = (value or "").strip()
    if (
        not filename
        or len(filename) > 200
        or re.search(r"[/\\\x00-\x1f\x7f]", filename)
    ):
        fail(422, "Invalid resume filename.")
    return filename


def parse_resume(request) -> dict:
    upload = request.FILES.get("resume")
    if upload is None or upload.size == 0:
        fail(400, "A nonempty resume is required.")
    if upload.size > MAX_RESUME_BYTES:
        fail(413, "Resume is too large.")
    original_filename = display_filename(upload.name)
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    extension = PurePosixPath(original_filename).suffix.lower()
    is_pdf = extension == ".pdf" and content_type == PDF_MIME
    is_docx = extension == ".docx" and content_type == DOCX_MIME
    if not is_pdf and not is_docx:
        fail(415, "Resume must be a PDF or DOCX with a matching media type.")
    data = upload.read()
    try:
        validate_resume_content(data, content_type)
    except Exception:
        fail(
            422,
            "Resume document structure is invalid or unsupported.",
        )
    return {
        "bytes": data,
        "originalFilename": original_filename,
        "contentType": content_type,
        "sizeBytes": len(data),
    }
