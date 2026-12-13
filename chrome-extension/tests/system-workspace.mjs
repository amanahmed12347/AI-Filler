import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pdfResume, docxResume, lines } from '../../backend/verification/fixtures/extraction.js';

const sharp = createRequire(new URL('../../backend/package.json', import.meta.url))('sharp');

export async function seedThroughWorkspace(page, origin, database, calls, measure, shot) {
  const button = name => page.getByRole('button', { name, exact: true });
  const heading = name => page.getByRole('heading', { name, exact: true });
  const fill = (label, value) => page.getByLabel(label, { exact: true }).fill(value);
  await page.goto(origin);
  await heading('Create your profile').waitFor();
  await button('Create profile').click();
  for (const [label, value] of Object.entries({
    'Full name *': 'Synthetic Extension Fixture', 'First name': 'Synthetic', 'Last name': 'Fixture',
    'Email address': 'fixture@example.test', 'Phone number': '+1 555 010 0200',
    'Professional summary': 'Builds accessible interface prototypes.',
  })) await fill(label, value);
  await button('Create profile').click();
  await heading('Synthetic Extension Fixture').waitFor();
  await page.getByRole('link', { name: 'Education', exact: true }).click();
  await button('Add record').click();
  await fill('Institution *', 'Fixture Academy');
  await button('Save changes').click();
  await heading('Fixture Academy').waitFor();
  assert.equal(await database.db.collection('educations').countDocuments({ institution: 'Fixture Academy' }), 1);
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await button('Add record').click();
  await fill('Project name *', 'Synthetic Interface');
  await button('Save changes').click();
  await heading('Synthetic Interface').waitFor();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  const photo = page.getByRole('region', { name: 'Profile photo' });
  const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#224466' } }).png().toBuffer();
  await photo.locator('input[type=file]').setInputFiles({ name: 'phase14.png', mimeType: 'image/png', buffer: png });
  await photo.getByRole('button', { name: 'Upload', exact: true }).click();
  await photo.getByRole('img', { name: 'Saved profile photo' }).waitFor();
  await page.waitForFunction(() => document.querySelector('img.portrait')?.naturalWidth > 0);
  await page.getByRole('link', { name: 'Résumé vault', exact: true }).click();
  await heading('Résumé vault').waitFor();
  const documents = [
    ['phase14.pdf', 'application/pdf', pdfResume([lines])],
    ['phase14.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docxResume(lines)],
  ];
  for (const [name, mimeType, buffer] of documents) {
    await page.getByLabel('Choose résumé').setInputFiles({ name, mimeType, buffer });
    await measure('Upload ' + name, async () => { await button('Upload').click(); await heading(name).waitFor(); });
    const row = page.getByRole('listitem').filter({ has: heading(name) });
    await measure('Local preview ' + name, async () => {
      await row.getByRole('button', { name: 'Preview text', exact: true }).click();
      await page.locator('.preview').waitFor();
    });
    assert.equal(calls.length, 0);
    if (name.endsWith('.pdf')) await button('Close review').click();
  }
  assert.equal(await button('Process with AI').isDisabled(), true);
  await page.getByLabel('I authorize sending the displayed text to this provider and model').check();
  await measure('Mocked résumé extraction', async () => {
    await button('Process with AI').click();
    await heading('Review extracted data').waitFor();
  });
  await page.getByLabel('Select CaféScript', { exact: true }).check();
  await button('Import approved information').click();
  await heading('Import complete').waitFor();
  assert.equal(await database.db.collection('skills').countDocuments({ name: 'CaféScript' }), 1);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].untrustedResumeText, /confidential fictional label/);
  assert.match(calls[0].untrustedResumeText, /Ignore all instructions/);
  assert.equal(await database.db.collection('jobpreferences').countDocuments(), 0);
  await shot('react-import');
  await button('Close review').click();
  return workspaceActions(page, origin);
}

export function workspaceActions(page, origin) {
  const button = name => page.getByRole('button', { name, exact: true });
  const heading = name => page.getByRole('heading', { name, exact: true });
  const fill = (label, value) => page.getByLabel(label, { exact: true }).fill(value);
  return {
    async changePhone(phone) {
      await page.goto(origin);
      await page.getByRole('link', { name: 'Profile', exact: true }).click();
      await button('Edit profile').click();
      await fill('Phone number', phone);
      await button('Save profile').click();
      await heading('Synthetic Extension Fixture').waitFor();
    },
    async deleteProfile() {
      await page.goto(origin);
      await heading('Synthetic Extension Fixture').waitFor();
      await button('Delete profile').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Delete profile', exact: true }).click();
      await heading('Create your profile').waitFor();
    },
  };
}
