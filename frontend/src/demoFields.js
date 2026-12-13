const options = (...labels) => labels.map(label => ({ label, value: label.toLowerCase() }));
export const demoFields = [
  { fieldId: 'first', label: 'First name', type: 'text', autocomplete: 'given-name' },
  { fieldId: 'last', label: 'Last name', type: 'text', autocomplete: 'family-name' },
  { fieldId: 'email', label: 'Email address', type: 'email', autocomplete: 'email' },
  { fieldId: 'phone', label: 'Phone number', type: 'tel', autocomplete: 'tel' },
  { fieldId: 'location', label: 'Current location', type: 'text' },
  { fieldId: 'role', label: 'Current role', type: 'text' },
  { fieldId: 'years', label: 'Years of experience', type: 'number' },
  { fieldId: 'available', label: 'Availability date', type: 'date' },
  { fieldId: 'mode', label: 'Preferred work mode', type: 'select', options: options('Onsite', 'Hybrid', 'Remote') },
  { fieldId: 'employment', label: 'Employment type', type: 'radio', options: options('Full-time', 'Part-time', 'Contract') },
  { fieldId: 'summary', label: 'Professional summary', type: 'textarea' },
  { fieldId: 'interest', label: 'Describe your professional background', type: 'textarea' },
  { fieldId: 'terms', label: 'I agree to the demo terms', type: 'checkbox', manual: true, options: options('Yes') },
];

export function snapshot(values) {
  return demoFields.map(({ manual, ...field }) => ({ ...field, currentValue: values[field.fieldId] ?? (manual ? false : '') }));
}

export function checkProposal(values, row, next) {
  const field = demoFields.find(item => item.fieldId === row.fieldId);
  if (!field || field.manual) return 'This field requires manual entry.';
  if ((values[field.fieldId] ?? '') !== (row.existingValue ?? '')) return 'This field changed. Request a fresh review.';
  if (typeof next !== 'string' && typeof next !== 'number') return 'There is no eligible value to apply.';
  const value = String(next);
  if (!value.trim() || value.length > 1000 || /<\/?[a-z][^>]*>|\b(?:javascript|vbscript|data):|\beval\s*\(/iu.test(value) ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value)) return 'Enter a valid plain-text value.';
  if (field.options && !field.options.some(option => option.value === value)) return 'Choose a current option.';
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address.';
  if (field.type === 'tel' && (!/^[+\d ().\-/xX#*]+$/.test(value) || !/\d/.test(value))) return 'Enter a valid phone number.';
  if (field.type === 'number' && (!Number.isFinite(Number(value)) || Number(value) < 0)) return 'Enter a non-negative number.';
  if (field.type === 'date') {
    const date = new Date(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) return 'Enter a valid date.';
  }
  return null;
}
