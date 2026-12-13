import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docxMime, pdfMime } from '../src/modules/resumes/format.js';
import { extractDocument, prepareText, textLimit } from '../src/modules/resumes/extraction/text.js';
import { docxResume, pdfResume } from '../verification/fixtures/extraction.js';

test('real multi-page PDF extraction preserves page order and accented text', async () => {
  const file = pdfResume([['Éva   Example', 'First section'], ['Second section']]);
  const original = Buffer.from(file);
  const result = await extractDocument(file, pdfMime);
  assert.match(result.text, /Éva Example[\s\S]*First section[\s\S]*Second section/u);
  assert.deepEqual(file, original);
});

test('real DOCX extraction preserves Unicode, paragraphs and table-cell separation', async () => {
  const result = await extractDocument(docxResume(['  Éva   Example ', 'Skills'], [['CaféScript', 'Ω tools']]), docxMime);
  assert.match(result.text, /Éva Example\s+Skills\s+CaféScript\s+Ω tools/u);
});

test('empty, image-only, encrypted, malformed and page-limit documents fail safely', async () => {
  for (const [bytes, type] of [
    [pdfResume([[]]), pdfMime], [pdfResume([[]], { image: true }), pdfMime],
    [pdfResume([['Hidden']], { encryptedMarker: true }), pdfMime],
    [pdfResume(Array.from({ length: 101 }, () => ['Fixture'])), pdfMime],
    [docxResume(), docxMime], [Buffer.from('corrupt'), docxMime], [Buffer.from('corrupt'), pdfMime],
  ]) await assert.rejects(extractDocument(bytes, type), { profileStatus: 422 });
});

test('text cap counts Unicode code points after whitespace normalization and label removal', async () => {
  const exact = '🙂'.repeat(textLimit);
  assert.deepEqual(prepareText(exact), { text: exact, warnings: [] });
  assert.deepEqual(prepareText('DOB: synthetic\r\n' + exact + 'x'), {
    text: exact, warnings: ['SENSITIVE_LABELS_OMITTED', 'TEXT_TRUNCATED'],
  });
  const extracted = await extractDocument(docxResume([exact + 'x']), docxMime);
  assert.deepEqual(extracted, { text: exact, warnings: ['TEXT_TRUNCATED'] });
});

test('local extraction honors a pre-cancelled request', async () => {
  await assert.rejects(extractDocument(docxResume(['Fixture']), docxMime, AbortSignal.abort()), { profileStatus: 499 });
});
