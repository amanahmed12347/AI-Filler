"""Local PDF/DOCX text extraction with redaction and truncation."""
from __future__ import annotations

import io
import re

import regex

from core.exceptions import fail
from resumes.format import DOCX_MIME, PDF_MIME, validate_resume_content

TEXT_LIMIT = 12000
_SENSITIVE_LINE = regex.compile(
    r"\b(?:date of birth|birth date|dob|ethnicity|race|religion|caste|gender identity|"
    r"sexual orientation|disability|passport|national id|social security|work authorization|"
    r"citizenship|sponsorship)\s*[:=]",
    regex.I | regex.U,
)
_CONTROL = regex.compile(r"[\x00-\x08\x0b\x0e-\x1f\x7f]", regex.U)
_SPACES = regex.compile(r"[^\S\n]+", regex.U)
_BLANKS = regex.compile(r"\n{3,}", regex.U)


def normalize_text(value: str) -> str:
    import unicodedata

    text = unicodedata.normalize("NFC", value)
    text = re.sub(r"\r\n?|\f", "\n", text)
    text = _CONTROL.sub("", text)
    lines = [_SPACES.sub(" ", line).strip() for line in text.split("\n")]
    return _BLANKS.sub("\n\n", "\n".join(lines)).strip()


def prepare_text(value: str) -> dict:
    lines = normalize_text(value).split("\n")
    redacted = [line for line in lines if not _SENSITIVE_LINE.search(line)]
    joined = normalize_text("\n".join(redacted))
    warnings = []
    if len(redacted) != len(lines):
        warnings.append("SENSITIVE_LABELS_OMITTED")
    characters = list(joined)
    if len(characters) > TEXT_LIMIT:
        characters = characters[:TEXT_LIMIT]
        warnings.append("TEXT_TRUNCATED")
    return {"text": "".join(characters), "warnings": warnings}


def _read_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data), strict=False)
    if reader.is_encrypted:
        raise ValueError("encrypted")
    if not 1 <= len(reader.pages) <= 100:
        raise ValueError("pages")
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def _read_docx(data: bytes) -> str:
    from docx import Document

    document = Document(io.BytesIO(data))
    lines = [paragraph.text for paragraph in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                lines.append(cell.text)
    return "\n".join(lines)


def extract_document(data: bytes, content_type: str) -> dict:
    try:
        validate_resume_content(data, content_type)
        if content_type == PDF_MIME:
            result = prepare_text(_read_pdf(data))
        elif content_type == DOCX_MIME:
            result = prepare_text(_read_docx(data))
        else:
            fail(415, "Unsupported resume format.")
    except Exception:
        result = None
    if not result or not result["text"].strip():
        fail(422, "Resume has no readable text or exceeds local extraction limits.")
    return result
