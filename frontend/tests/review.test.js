import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProposal, snapshot } from '../src/demoFields.js';
import { records, payload } from '../src/formFields.js';

test('review protects stale targets and manual declarations', () => {
  assert.equal(checkProposal({ first: 'Edited' }, { fieldId: 'first', existingValue: '' }, 'Taylor'), 'This field changed. Request a fresh review.');
  assert.equal(checkProposal({}, { fieldId: 'terms', existingValue: '' }, 'yes'), 'This field requires manual entry.');
  assert.equal(checkProposal({}, { fieldId: 'first', existingValue: '' }, 'Taylor'), null);
});

test('review validates edited proposals against the current control', () => {
  assert.equal(checkProposal({}, { fieldId: 'mode', existingValue: '' }, 'other'), 'Choose a current option.');
  assert.equal(checkProposal({}, { fieldId: 'mode', existingValue: '' }, 'remote'), null);
  assert.equal(checkProposal({}, { fieldId: 'available', existingValue: '' }, '2025-02-29'), 'Enter a valid date.');
  assert.equal(checkProposal({}, { fieldId: 'first', existingValue: '' }, '<script>text'), 'Enter a valid plain-text value.');
});

test('snapshot and profile inputs preserve types and protected fields', () => {
  const fields = snapshot({ years: '0', terms: false });
  assert.equal(fields.find(item => item.fieldId === 'years').currentValue, '0');
  assert.equal(fields.find(item => item.fieldId === 'terms').currentValue, false);
  assert.equal(fields.some(item => Object.hasOwn(item, 'manual')), false);
  const record = payload(records.education[2], { institution: '  College  ', graduationYear: '2024', isCurrent: true, endDate: '2025-09', coursework: 'Math\n\nScience' });
  assert.equal(record.institution, 'College');
  assert.equal(record.graduationYear, 2024);
  assert.equal(record.endDate, '');
  assert.deepEqual(record.coursework, ['Math', 'Science']);
});
