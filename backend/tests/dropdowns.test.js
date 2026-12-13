import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optionValue } from '../src/modules/autofill/fields.js';

test('equivalences are scoped and unique and never accept opaque IDs', () => {
  const match = (source, fact, ...labels) => optionValue({ choice: true,
    options: labels.map((label, i) => ({ label, value: String(i + 1) })) }, fact, undefined, source)?.optionLabel;
  for (const [old, current] of [['Bangalore', 'Bengaluru'], ['Bombay', 'Mumbai'],
    ['Madras', 'Chennai'], ['Calcutta', 'Kolkata'], ['Gurgaon', 'Gurugram']]) {
    assert.equal(match('preferredLocations', old, current + ', India'), current + ', India');
    assert.equal(match('city', current, old), old);
    assert.equal(match('institution', old, current), undefined);
    assert.equal(match('city', old, current, current + ', India'), undefined);
    assert.equal(match('city', old, current, old), old);
  }
  assert.equal(match('city', 'Bangalore', 'Bengaluru, Ohio'), undefined);
  assert.equal(match('degree', 'B.Sc.', 'Bachelor of Science'), 'Bachelor of Science');
  assert.equal(match('degree', 'B.Sc.', 'Master of Science'), undefined);
  assert.equal(match('city', '1', 'Delhi'), undefined);
});
