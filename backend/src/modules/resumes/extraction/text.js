import { fork } from 'node:child_process';
import { fail } from '../../profile/routes.js';

export const textLimit = 12000;
const sensitiveLine = /\b(?:date of birth|birth date|dob|ethnicity|race|religion|caste|gender identity|sexual orientation|disability|passport|national id|social security|work authorization|citizenship|sponsorship)\s*[:=]/iu;
let activeWorkers = 0;

export function normalizeText(value) {
  return value.normalize('NFC')
    .replace(/\r\n?|\f/g, '\n')
    .replace(/[\x00-\x08\x0b\x0e-\x1f\x7f]/g, '')
    .split('\n').map(line => line.replace(/[^\S\n]+/gu, ' ').trim()).join('\n')
    .replace(/\n{3,}/gu, '\n\n').trim();
}

export function prepareText(value) {
  const lines = normalizeText(value).split('\n');
  const redacted = lines.filter(line => !sensitiveLine.test(line));
  const joined = normalizeText(redacted.join('\n'));
  const characters = [];
  const warnings = [];
  if (redacted.length !== lines.length) warnings.push('SENSITIVE_LABELS_OMITTED');
  for (const char of joined) {
    if (characters.length === textLimit) {
      warnings.push('TEXT_TRUNCATED');
      break;
    }
    characters.push(char);
  }
  return { text: characters.join(''), warnings };
}

export async function extractDocument(bytes, contentType, signal) {
  if (signal?.aborted) fail(499, 'Resume extraction was cancelled.');
  if (activeWorkers >= 2) fail(429, 'Local document processing is busy.');
  // Keep native PDF dependencies and provider credentials outside the parser's shared runtime.
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'PATH', 'TEMP', 'TMP']
    .filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]));
  const child = fork(new URL('./worker.js', import.meta.url), [], {
    env, execArgv: ['--max-old-space-size=128', '--max-semi-space-size=16'],
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced', windowsHide: true,
  });
  activeWorkers++;
  let closed = false;
  let result;
  const exit = new Promise(resolve => child.once('close', code => {
    closed = true;
    resolve(code);
  }));
  let timer;
  let cancel;
  try {
    const code = await Promise.race([
      exit,
      new Promise((_, reject) => {
        const error = code => Object.assign(new Error(), { code });
        cancel = () => reject(error('CANCELLED'));
        signal?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => reject(error('UNREADABLE')), 10000);
        child.once('message', message => { result = message; });
        child.once('error', () => reject(error('UNREADABLE')));
        child.send({ bytes, contentType }, error => {
          if (error) reject(Object.assign(new Error(), { code: 'UNREADABLE' }));
        });
      }),
    ]);
    if (code !== 0 || !result?.text?.trim()) fail(422, 'Resume has no readable text or exceeds local extraction limits.');
    return result;
  } catch (error) {
    if (error.code === 'CANCELLED') fail(499, 'Resume extraction was cancelled.');
    if (error.profileStatus) throw error;
    fail(422, 'Resume could not be read within local extraction limits.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    try {
      if (!closed) {
        child.kill();
        await exit;
      }
    } finally {
      activeWorkers--;
    }
  }
}
