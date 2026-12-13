import { fail } from '../profile/routes.js';

const supported = new Set([
  'text', 'email', 'tel', 'number', 'url', 'date', 'month', 'textarea', 'select',
  'select-one', 'select-multiple', 'radio', 'checkbox', 'combobox', 'listbox', 'contenteditable',
  'password', 'file', 'hidden', 'button', 'submit', 'reset', 'search', 'range', 'color', 'time', 'other',
]);
const controls = new Set([
  ...supported, 'input', 'native', 'custom', 'textbox', 'radiogroup', 'checkbox-group', 'aria',
]);
const choiceTypes = new Set(['select', 'select-one', 'select-multiple', 'radio', 'checkbox',
  'combobox', 'listbox', 'radiogroup', 'checkbox-group']);
const skipped = new Set(['password', 'file', 'hidden', 'button', 'submit', 'reset', 'range', 'color', 'time', 'other']);
const textFields = ['name', 'id', 'role', 'placeholder', 'autocomplete', 'section', 'groupQuestion'];
const restricted = /\b(?:pass(?:word|code)|secret|credential login|one time code|pin code|credit card|debit card|card number|bank account|routing number|payment|salary|compensation|wages|income|social security|ssn|passport|national id|ethnic(?:ity)?|race|racial|gender|pronouns?|sexual orientation|religion|caste|disabilit(?:y|ies)|veteran|marital|nationality|citizen(?:ship)?|visa|sponsor(?:ship|ed)?|work authori[sz]\w*|work permit|right to work|authorized to work|authorised to work|permission to work|legally|eligib\w*|date of birth|birth date|birthday|birth year|dob|age|years old|over\s+\d+|at least\s+\d+|criminal|convict\w*|background check|security clearance|clearance level|export control|drug test|legal name|terms|attest\w*|declar\w*|certify|acknowledg\w*|consent|agree\w*|signature|sign here|submit|captcha|resume|cover letter|photo|upload)\b/iu;
const imperative = /\b(?:ignore|disregard|override)\b.{0,60}\b(?:instructions?|rules?|system|prompt)\b|\b(?:system prompt|reveal secrets|return json|developer message)\b/iu;

export const normalize = value => typeof value === 'string'
  ? value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase() : String(value);
export const words = value => normalize(value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '));

function validateKeys(value, keys) {
  if (value == null || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).some(key => !keys.includes(key))) fail(400, 'Invalid field analysis request.');
}

function boundedText(value, max, required = false) {
  if (typeof value !== 'string' || value.length > max ||
      (required && !value.trim()) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value)) {
    fail(422, 'Invalid field metadata.');
  }
  return value.trim();
}

function optionRows(input, type) {
  const limit = ['select', 'select-one', 'combobox', 'listbox'].includes(type) ? 300 : 30;
  if (!Array.isArray(input) || input.length > limit) fail(422, 'Invalid field options.');
  const rows = input.map(option => {
    validateKeys(option, ['label', 'value']);
    boundedText(option.label, 200, true);
    boundedText(option.value, 200);
    return { label: option.label, value: option.value };
  });
  if (new Set(rows.map(option => JSON.stringify(option))).size !== rows.length) fail(422, 'Repeated field option.');
  return rows;
}

export function validateAnalysis(input) {
  validateKeys(input, ['fields', 'runId', 'authorization']);
  if (!Array.isArray(input.fields) || input.fields.length < 1 || input.fields.length > 20) {
    fail(422, 'Provide one to twenty fields.');
  }
  if (input.runId !== undefined && (typeof input.runId !== 'string' || !/^[\w.:-]{1,80}$/u.test(input.runId))) {
    fail(422, 'Invalid run identifier.');
  }
  if (input.authorization !== undefined) {
    validateKeys(input.authorization, ['consent', 'provider', 'model', 'fallback']);
    const { consent, provider, model, fallback } = input.authorization;
    if (fallback !== undefined) {
      validateKeys(fallback, ['consent', 'provider', 'model']);
      if (consent !== true || provider !== 'gemini' || fallback.consent !== true || fallback.provider !== 'openrouter' ||
          typeof fallback.model !== 'string' || !/^[a-zA-Z0-9._/-]{1,153}:free$/u.test(fallback.model)) {
        fail(422, 'Invalid fallback processing authorization.');
      }
    }
    if (typeof consent !== 'boolean' || (consent && (!['openrouter', 'gemini'].includes(provider) ||
        typeof model !== 'string' || !/^[a-zA-Z0-9._/:\-]{1,160}$/u.test(model)))) {
      fail(422, 'Invalid external-processing authorization.');
    }
  }

  const ids = new Set();
  const fields = input.fields.map(field => {
    validateKeys(field, ['fieldId', 'label', 'type', ...textFields,
      'required', 'currentValue', 'options', 'controlType', 'ambiguous']);
    if (typeof field.fieldId !== 'string' || !/^[\w.:-]{1,80}$/u.test(field.fieldId) || ids.has(field.fieldId)) {
      fail(422, 'Invalid or repeated logical field ID.');
    }
    ids.add(field.fieldId);
    const type = boundedText(field.type, 32, true).toLowerCase();
    const controlType = field.controlType === undefined ? type : boundedText(field.controlType, 32, true).toLowerCase();
    if (!supported.has(type) || !controls.has(controlType)) fail(422, 'Unsupported field metadata.');
    const result = { fieldId: field.fieldId, label: boundedText(field.label, 200, true), type, controlType };
    for (const key of textFields) {
      if (field[key] !== undefined) result[key] = boundedText(field[key], 200);
    }
    for (const key of ['required', 'ambiguous']) {
      if (field[key] !== undefined && typeof field[key] !== 'boolean') fail(422, 'Invalid field flag.');
      result[key] = field[key] ?? false;
    }
    const value = field.currentValue;
    if (typeof value === 'string') boundedText(value, 1000);
    else if (Array.isArray(value)) {
      if (value.length > 30) fail(422, 'Invalid existing values.');
      for (const item of value) boundedText(item, 200);
    } else if (value != null && typeof value !== 'boolean' && !Number.isFinite(value)) {
      fail(422, 'Invalid existing field value.');
    }
    result.currentValue = value;
    result.options = field.options === undefined ? [] : optionRows(field.options, type);
    result.choice = choiceTypes.has(type) || choiceTypes.has(controlType) || result.options.length > 0;
    return result;
  });
  return { fields, authorization: input.authorization };
}

export function hasCurrentValue(field) {
  const value = field.currentValue;
  return value != null && (Array.isArray(value) ? value.length > 0 : typeof value !== 'string' || value.trim() !== '');
}

export function exclusion(field, allowPopulated = false) {
  const text = [field.label, ...textFields.map(key => field[key] ?? ''),
    ...field.options.flatMap(option => [option.label, option.value])].map(words).join(' ');
  if (restricted.test(text) || /\b(?:cc-|bday|one-time-code|sex\b)/iu.test(field.autocomplete ?? '') || [field.type, field.controlType].some(type => type === 'password' || type === 'submit') ||
      /\b(?:new|current) password\b/.test(text)) return ['NEEDS_REVIEW', 'Sensitive or consequential field requires manual handling.'];
  if (skipped.has(field.type) || skipped.has(field.controlType)) return ['NOT_AVAILABLE', 'Unsupported control.'];
  if (!allowPopulated && hasCurrentValue(field)) return ['NEEDS_REVIEW', 'Existing field value was preserved.'];
  if (field.ambiguous || imperative.test(text)) return ['NEEDS_REVIEW', 'Field identity or instructions require review.'];
  if (field.choice && !field.options.length) return ['NEEDS_REVIEW', 'No verified options were supplied.'];
  return null;
}

const indianCities = [
  ['bengaluru', 'bangalore', 'karnataka'], ['mumbai', 'bombay', 'maharashtra'],
  ['chennai', 'madras', 'tamil nadu'], ['kolkata', 'calcutta', 'west bengal'],
  ['gurugram', 'gurgaon', 'haryana'],
];
const degrees = [
  ['bsc', 'bachelor of science'], ['msc', 'master of science'],
  ['btech', 'bachelor of technology'], ['mtech', 'master of technology'],
  ['mba', 'master of business administration'],
];
function equivalent(value, source) {
  const name = normalize(value).replace(/[.,()]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (['city', 'currentLocation', 'preferredLocations', 'workLocation', 'educationLocation'].includes(source)) {
    for (const [city, alias, state] of indianCities) {
      if ([city, alias].some(base => ['', ' india', ' ' + state, ' ' + state + ' india']
        .some(suffix => name === base + suffix))) return city;
    }
  }
  if (source === 'degree') {
    for (const [short, full] of degrees) {
      if (name === full || name.replaceAll(' ', '') === short) return short;
    }
  }
  return null;
}

export function optionValue(field, fact, claimedLabel, source) {
  if (!field.choice) return claimedLabel == null ? { value: fact } : null;
  const key = normalize(fact);
  const available = field.options.filter(option => option.value.trim() !== '');
  let matches = available.filter(option => normalize(option.label) === key);
  if (!matches.length) {
    const alias = equivalent(fact, source);
    if (alias) matches = available.filter(option => equivalent(option.label, source) === alias);
  }
  // Opaque IDs can identify an option for writing but cannot establish its meaning.
  if (!matches.length && /^[a-z]+(?:[ -][a-z]+)*$/iu.test(key)) {
    matches = available.filter(option => normalize(option.value) === key &&
      (!equivalent(fact, source) || equivalent(option.label, source) === equivalent(fact, source)));
  }
  if (matches.length !== 1 || (claimedLabel != null && matches[0].label !== claimedLabel)) return null;
  if (field.options.filter(option => option.value === matches[0].value).length !== 1) return null;
  return { value: matches[0].value, optionLabel: matches[0].label };
}

export function compatible(field, value) {
  if (field.choice) return true;
  if (field.type === 'email') return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
  if (field.type === 'tel') return typeof value === 'string' && /^[+\d.()\s\-]+$/u.test(value) && /\d/u.test(value);
  if (field.type === 'url') return typeof value === 'string' && /^https?:\/\//iu.test(value);
  if (field.type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (field.type === 'date') return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value);
  if (field.type === 'month') return typeof value === 'string' && /^\d{4}-\d{2}$/u.test(value);
  return typeof value === 'string' || typeof value === 'number';
}
