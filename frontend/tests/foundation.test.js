import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const origin = 'http://127.0.0.1:5173';

test('renders against the real proxy, loads tokens and handles connection states', async t => {
  const browser = await chromium.launch({ channel: 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const response = page.waitForResponse(response => response.url() === origin + '/api/ready');
  await page.goto(origin + '/#connection');
  assert.equal((await response).status(), 200);
  await page.getByRole('heading', { name: 'AI Filler' }).waitFor();
  await page.getByText('Connected', { exact: true }).waitFor();
  await page.getByText('Ready', { exact: true }).waitFor();
  assert.equal(await page.locator('body').evaluate(node => getComputedStyle(node).backgroundColor),
    'rgb(245, 244, 223)');
  assert.equal(await page.locator('.status-card').evaluate(node => getComputedStyle(node).borderRadius),
    '16px');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => [...document.fonts].some(font =>
    font.family.includes('Inter') && font.status === 'loaded')), true);

  await mkdir('../.local/evidence', { recursive: true });
  await page.screenshot({ path: '../.local/evidence/phase-1-desktop.png' });
  await page.setViewportSize({ width: 320, height: 640 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Check again' }).focus();
  assert.equal(await page.getByRole('button', { name: 'Check again' })
    .evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle === 'solid'), true);

  let release;
  const requestHeld = new Promise(resolve => { release = resolve; });
  await page.route('**/api/ready', async route => {
    await requestHeld;
    await route.fulfill({ status: 503, json: { success: false, data: { database: 'unavailable' } } });
  });
  await page.getByRole('button', { name: 'Check again' }).click();
  await page.getByText('Checking backend…').waitFor();
  release();
  await page.getByText('Unavailable', { exact: true }).waitFor();

  await page.unroute('**/api/ready');
  await page.route('**/api/ready', route => route.abort());
  await page.getByRole('button', { name: 'Check again' }).click();
  await page.getByText('Unknown', { exact: true }).waitFor();
});
