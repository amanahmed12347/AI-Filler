"""Field metadata validation and matching helpers for the autofill API."""
from __future__ import annotations

import json
import math
import unicodedata

import regex

from core.exceptions import fail

SUPPORTED_TYPES = frozenset([
  'text', 'email', 'tel', 'number', 'url', 'date', 'month', 'textarea', 'select',
  'select-one', 'select-multiple', 'radio', 'checkbox', 'combobox', 'listbox', 'contenteditable',
  'password', 'file', 'hidden', 'button', 'submit', 'reset', 'search', 'range', 'color', 'time', 'other',
])
CONTROLS = frozenset([
  *SUPPORTED_TYPES, 'input', 'native', 'custom', 'textbox', 'radiogroup', 'checkbox-group', 'aria',
])
CHOICE_TYPES = frozenset(['select', 'select-one', 'select-multiple', 'radio', 'checkbox',
  'combobox', 'listbox', 'radiogroup', 'checkbox-group'])
SKIPPED = frozenset(['password', 'file', 'hidden', 'button', 'submit', 'reset', 'range', 'color', 'time', 'other'])
TEXT_FIELDS = ['name', 'id', 'role', 'placeholder', 'autocomplete', 'section', 'groupQuestion']

RESTRICTED = regex.compile(
  r"\b(?:pass(?:word|code)|secret|credential login|one time code|pin code|credit card|debit card|"
  r"card number|bank account|routing number|payment|salary|compensation|wages|income|social security|"
  r"ssn|passport|national id|ethnic(?:ity)?|race|racial|gender|pronouns?|sexual orientation|religion|"
  r"caste|disabilit(?:y|ies)|veteran|marital|nationality|citizen(?:ship)?|visa|sponsor(?:ship|ed)?|"
  r"work authori[sz]\w*|work permit|right to work|authorized to work|authorised to work|permission to work|"
  r"legally|eligib\w*|date of birth|birth date|birthday|birth year|dob|age|years old|at least\s+\d+|"
  r"criminal|convict\w*|background check|security clearance|clearance level|export control|drug test|"
  r"legal name|terms|attest\w*|declar\w*|certify|acknowledg\w*|consent|agree\w*|signature|sign here|"
  r"submit|captcha|resume|cover letter|photo|upload)\b",
  regex.I | regex.U,
)
IMPLEMENT = regex.compile(
  r"\b(?:ignore|disregard)\b.{0,60}\b(?:instructions?|rules?|system|prompt)\b"
  r"|\b(?:system prompt|reveal secrets|return json|developer message)\b",
  regex.I | regex.U,
)
CC_PATTERN = regex.compile(r"\b(?:cc-|bday|one-time-code|sex\b)", regex.I | regex.U)
PASSWORD_TEXT = regex.compile(r"\b(?:new|current) password\b")
CONTROL_CHARS = regex.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_WHITESPACE = regex.compile(r"\s+")
_CAMEL_BOUNDARY = regex.compile(r"([a-z])([A-Z])")
_IDENT_RE = regex.compile(r"^[\w.:-]{1,80}$", regex.U)
_RUN_ID_RE = regex.compile(r"^[\w.:-]{1,80}$", regex.U)
_MODEL_RE = regex.compile(r"^[a-zA-Z0-9._/-]{1,160}$")
_FALLBACK_MODEL_RE = regex.compile(r"^[a-zA-Z0-9._/-]{1,153}:free$")
_OPAQUE_ID_RE = regex.compile(r"^[a-z]+(?:[ -][a-z]+)*$", regex.I | regex.U)

FIELD_KEYS = frozenset(['fieldId', 'label', 'type', *TEXT_FIELDS,
  'required', 'currentValue', 'options', 'controlType', 'ambiguous'])

_EMAIL_RE = regex.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", regex.U)
_TEL_RE = regex.compile(r"^[+\d.()\s\-]+$", regex.U)
_URL_RE = regex.compile(r"^https?://", regex.I | regex.U)
_DATE_RE = regex.compile(r"^\d{4}-\d{2}-\d{2}$", regex.U)
_MONTH_RE = regex.compile(r"^\d{4}-\d{2}$", regex.U)

INDIAN_CITIES = [
  ['bengaluru', 'bangalore', 'karnataka'], ['mumbai', 'bombay', 'maharashtra'],
  ['chennai', 'madras', 'tamil nadu'], ['kolkata', 'calcutta', 'west bengal'],
  ['gurugram', 'gurgaon', 'haryana'],
]
DEGREES = [
  ['bsc', 'bachelor of science'], ['msc', 'master of science'],
  ['btech', 'bachelor of technology'], ['mtech', 'master of technology'],
  ['mba', 'master of business administration'],
]


def _js_string(value) -> str:
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (list, tuple)):
        return ",".join(_js_string(item) for item in value)
    if isinstance(value, dict):
        return "[object Object]"
    return str(value)


def normalize(value):
    if isinstance(value, str):
        value = unicodedata.normalize("NFC", value).strip()
        value = _WHITESPACE.sub(" ", value)
        return value.lower()
    return _js_string(value)


def words(value) -> str:
    if not isinstance(value, str):
        value = _js_string(value)
    value = _CAMEL_BOUNDARY.sub(r"\1 \2", value)
    value = value.replace("_", " ").replace("-", " ")
    return normalize(value)


def _is_plain_object(value) -> bool:
    return isinstance(value, dict)


def _require_plain_object(value, keys=None, message="Invalid field analysis request.") -> None:
    if value is None or not _is_plain_object(value):
        fail(400, message)
    if keys is not None and any(key not in keys for key in value):
        fail(400, message)


def bounded_text(value, maximum: int, required: bool = False) -> str:
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()) \
            or CONTROL_CHARS.search(value):
        fail(422, "Invalid field metadata.")
    return value.strip()


def _is_finite_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _option_rows(input, type: str):
    limit = 300 if type in ('select', 'select-one', 'combobox', 'listbox') else 30
    if not isinstance(input, list) or len(input) > limit:
        fail(422, "Invalid field options.")
    rows = []
    seen = set()
    for option in input:
        _require_plain_object(option, ['label', 'value'])
        label = bounded_text(option['label'], 200, required=True)
        value = bounded_text(option['value'], 200)
        row = {'label': label, 'value': value}
        token = json.dumps(row, sort_keys=True)
        if token in seen:
            fail(422, "Repeated field option.")
        seen.add(token)
        rows.append(row)
    return rows


def _validate_field(field, ids: set) -> dict:
    _require_plain_object(field, FIELD_KEYS)
    field_id = field.get('fieldId')
    if not isinstance(field_id, str) or not _IDENT_RE.match(field_id) or field_id in ids:
        fail(422, "Invalid or repeated logical field ID.")
    ids.add(field_id)
    type_ = bounded_text(field.get('type'), 32, required=True).lower()
    control_type = type_ if 'controlType' not in field else bounded_text(field['controlType'], 32, required=True).lower()
    if type_ not in SUPPORTED_TYPES or control_type not in CONTROLS:
        fail(422, "Unsupported field metadata.")
    result = {
        'fieldId': field_id,
        'label': bounded_text(field.get('label'), 200, required=True),
        'type': type_,
        'controlType': control_type,
    }
    for key in TEXT_FIELDS:
        if key in field:
            result[key] = bounded_text(field[key], 200)
    for key in ('required', 'ambiguous'):
        if key in field:
            if not isinstance(field[key], bool):
                fail(422, "Invalid field flag.")
            result[key] = field[key]
        else:
            result[key] = False
    value = field.get('currentValue')
    if isinstance(value, str):
        bounded_text(value, 1000)
    elif isinstance(value, list):
        if len(value) > 30:
            fail(422, "Invalid existing values.")
        for item in value:
            bounded_text(item, 200)
    elif value is not None and not isinstance(value, bool) and not _is_finite_number(value):
        fail(422, "Invalid existing field value.")
    result['currentValue'] = value
    if 'options' in field:
        options = _option_rows(field['options'], type_)
    else:
        options = []
    result['options'] = options
    result['choice'] = type_ in CHOICE_TYPES or control_type in CHOICE_TYPES or len(options) > 0
    return result


def validate_analysis(input):
    _require_plain_object(input, ['fields', 'runId', 'authorization'])
    if not isinstance(input['fields'], list) or not 1 <= len(input['fields']) <= 20:
        fail(422, "Provide one to twenty fields.")
    if 'runId' in input:
        run_id = input['runId']
        if not isinstance(run_id, str) or not _RUN_ID_RE.match(run_id):
            fail(422, "Invalid run identifier.")
    authorization = None
    if 'authorization' in input:
        authorization = input['authorization']
        _require_plain_object(authorization, ['consent', 'provider', 'model', 'fallback'])
        if 'fallback' in authorization:
            fallback = authorization['fallback']
            _require_plain_object(fallback, ['consent', 'provider', 'model'])
            if fallback.get('consent') is not True or fallback.get('provider') != 'openrouter' \
                    or not isinstance(fallback.get('model'), str) \
                    or not _FALLBACK_MODEL_RE.match(fallback['model']):
                fail(422, "Invalid fallback processing authorization.")
        consent = authorization.get('consent')
        if not isinstance(consent, bool):
            fail(422, "Invalid external-processing authorization.")
        if consent:
            provider = authorization.get('provider')
            model = authorization.get('model')
            if provider not in ('openrouter', 'gemini') or not isinstance(model, str) or not _MODEL_RE.match(model):
                fail(422, "Invalid external-processing authorization.")
    ids = set()
    fields = [_validate_field(field, ids) for field in input['fields']]
    return {'fields': fields, 'authorization': authorization}


def has_current_value(field) -> bool:
    value = field.get('currentValue')
    if value is None:
        return False
    if isinstance(value, list):
        return len(value) > 0
    if isinstance(value, str):
        return value.strip() != ''
    return True


def _field_text(field) -> str:
    parts = [field['label']]
    for key in TEXT_FIELDS:
        parts.append(field.get(key) if field.get(key) is not None else '')
    for option in field['options']:
        parts.append(option['label'])
        parts.append(option['value'])
    return ' '.join(words(part) for part in parts)


def exclusion(field, allow_populated: bool = False):
    text = _field_text(field)
    autocomplete = field.get('autocomplete') or ''
    if RESTRICTED.search(text) or CC_PATTERN.search(autocomplete) \
            or any(kind in ('password', 'submit') for kind in (field['type'], field['controlType'])) \
            or PASSWORD_TEXT.search(text):
        return ['NEEDS_REVIEW', 'Sensitive or consequential field requires manual handling.']
    if field['type'] in SKIPPED or field['controlType'] in SKIPPED:
        return ['NOT_AVAILABLE', 'Unsupported control.']
    if not allow_populated and has_current_value(field):
        return ['NEEDS_REVIEW', 'Existing field value was preserved.']
    if field.get('ambiguous') or IMPLEMENT.search(text):
        return ['NEEDS_REVIEW', 'Field identity or instructions require review.']
    if field['choice'] and not field['options']:
        return ['NEEDS_REVIEW', 'No verified options were supplied.']
    return None


def compatible(field, value) -> bool:
    if field['choice']:
        return True
    if field['type'] == 'email':
        return isinstance(value, str) and bool(_EMAIL_RE.match(value))
    if field['type'] == 'tel':
        return isinstance(value, str) and bool(_TEL_RE.match(value)) and any(char.isdigit() for char in value)
    if field['type'] == 'url':
        return isinstance(value, str) and bool(_URL_RE.match(value))
    if field['type'] == 'number':
        return _is_finite_number(value)
    if field['type'] == 'date':
        return isinstance(value, str) and bool(_DATE_RE.match(value))
    if field['type'] == 'month':
        return isinstance(value, str) and bool(_MONTH_RE.match(value))
    return isinstance(value, str) or _is_finite_number(value)


def _is_city_source(source: str) -> bool:
    return source in ('city', 'currentLocation', 'preferredLocations', 'workLocation', 'educationLocation')


def equivalent(value, source: str):
    name = normalize(value).replace('.', ' ').replace(',', ' ').replace('(', ' ').replace(')', ' ')
    name = regex.sub(r"\s+", ' ', name).strip()
    if _is_city_source(source):
        for city, alias, state in INDIAN_CITIES:
            bases = [city, alias]
            suffixes = ['', ' india', ' ' + state, ' ' + state + ' india']
            if any(base + suffix == name for base in bases for suffix in suffixes):
                return city
    if source == 'degree':
        for short, full in DEGREES:
            if name == full or regex.sub(r"\s+", '', name) == short:
                return short
    return None


def option_value(field, fact, claimed_label=None, source=None):
    if not field['choice']:
        return {'value': fact} if claimed_label is None else None
    key = normalize(fact)
    available = [option for option in field['options'] if option['value'].strip() != '']
    matches = [option for option in available if normalize(option['label']) == key]
    if not matches:
        alias = equivalent(fact, source)
        if alias:
            matches = [option for option in available if equivalent(option['label'], source) == alias]
    if not matches and bool(_OPAQUE_ID_RE.match(key)):
        matches = [option for option in available
                   if normalize(option['value']) == key
                   and (not equivalent(fact, source) or equivalent(option['label'], source) == equivalent(fact, source))]
    if len(matches) != 1 or (claimed_label is not None and matches[0]['label'] != claimed_label):
        return None
    if len([option for option in field['options'] if option['value'] == matches[0]['value']]) != 1:
        return None
    return {'value': matches[0]['value'], 'optionLabel': matches[0]['label']}


def classify(field, allowPopulated: bool = False):
    """Lazy re-export; the full classification lives in autofill.context."""
    from autofill.context import classify
    return classify(field, allowPopulated)
