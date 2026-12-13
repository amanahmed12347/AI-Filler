import { Schema, Types } from 'mongoose';

function strictCast(type, accepts) {
  return value => {
    if (value != null && !accepts(value)) throw new TypeError(`Expected ${type}.`);
    return value;
  };
}

export function text(options = {}) {
  return {
    type: String,
    cast: strictCast('a string', value => typeof value === 'string'),
    trim: true,
    maxlength: 200,
    ...options,
  };
}

export function number(options = {}) {
  return {
    type: Number,
    cast: strictCast('a finite number', Number.isFinite),
    min: 0,
    ...options,
  };
}

export function integer(options = {}) {
  return number({
    validate: { validator: value => value == null || Number.isSafeInteger(value), message: 'Expected a safe integer.' },
    ...options,
  });
}

export function boolean(options = {}) {
  return {
    type: Boolean,
    cast: strictCast('a boolean', value => typeof value === 'boolean'),
    ...options,
  };
}

export function instant(options = {}) {
  return {
    type: Date,
    cast: strictCast('a valid Date', value => value instanceof Date && Number.isFinite(+value)),
    ...options,
  };
}

export function list(item, max = 50) {
  return {
    type: [item],
    default: () => [],
    castNonArrays: false,
    validate: {
      validator: values => Array.isArray(values) &&
        values.length <= max && values.every(value => value != null),
      message: `Expected at most ${max} non-null items.`,
    },
  };
}

export function validCalendar(value, monthPrecision = false) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  if (!match || (!monthPrecision && !match[3])) return false;
  const [, year, month, day = '01'] = match;
  if (year === '0000') return false;
  const normalized = `${year}-${month}-${day}`;
  const date = new Date(normalized + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === normalized;
}

export function calendar({ monthPrecision = false, past = false } = {}) {
  return text({
    maxlength: 10,
    validate: {
      validator: value => value == null || value === '' ||
        (validCalendar(value, monthPrecision) && (!past || value < new Date().toISOString().slice(0, 10))),
      message: 'Invalid calendar date.',
    },
  });
}

export function checkDateOrder(record, startPath, endPath) {
  const start = record[startPath];
  const end = record[endPath];
  if (!start || !end) return;
  const precision = Math.min(start.length, end.length);
  if (end.slice(0, precision) < start.slice(0, precision)) {
    record.invalidate(endPath, 'End date precedes start date.');
  }
}

export function webUrl(options = {}) {
  return text({
    maxlength: 2048,
    validate: {
      validator(value) {
        if (value == null || value === '') return true;
        if (!/^https?:\/\//i.test(value) || /\s|\\/.test(value)) return false;
        try {
          const url = new URL(value);
          return !url.username && !url.password;
        } catch {
          return false;
        }
      },
      message: 'Expected an HTTP(S) URL without credentials.',
    },
    ...options,
  });
}

export function publicId() {
  return integer({ min: 1, required: true, immutable: true });
}

export function profileReference() {
  return {
    type: Schema.Types.ObjectId,
    ref: 'UserProfile',
    required: true,
    immutable: true,
    cast: strictCast('an ObjectId', value => value instanceof Types.ObjectId),
  };
}

export function comparisonKey(value) {
  return value.trim().normalize('NFC').toLowerCase();
}
