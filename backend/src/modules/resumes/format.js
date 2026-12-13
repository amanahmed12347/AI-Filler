import { crc32 } from 'node:zlib';
import path from 'node:path';
import yauzl from 'yauzl';
import { SaxesParser } from 'saxes';
import { singleUpload, uploadError } from '../../storage/upload.js';

export const maxResumeBytes = 10 * 1024 * 1024;
export const pdfMime = 'application/pdf';
export const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const upload = singleUpload('resume', 'Resume', maxResumeBytes);
const maxEntries = 512;
const maxEntryBytes = 16 * 1024 * 1024;
const maxExpandedBytes = 64 * 1024 * 1024;
const mainType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const contentNamespace = 'http://schemas.openxmlformats.org/package/2006/content-types';
const relationshipsNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
const wordNamespaces = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const mainRelationships = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument',
]);

function invalid() {
  return new Error('Invalid document structure.');
}

function validatePdf(bytes) {
  const data = bytes.toString('latin1');
  if (!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)/.test(data) || /\/Encrypt\b/.test(data)) throw invalid();
  const tailStart = Math.max(0, data.length - 8192);
  const trailer = /(?:^|\r|\n)startxref[\x00\t\n\f\r ]+(\d+)[\x00\t\n\f\r ]+%%EOF[\x00\t\n\f\r ]*$/.exec(data.slice(tailStart));
  if (!trailer) throw invalid();
  const offset = Number(trailer[1]);
  const end = tailStart + trailer.index + 1;
  if (!Number.isSafeInteger(offset) || offset < 9 || offset >= end) throw invalid();
  const head = data.slice(offset, Math.min(end, offset + 65536));
  const dictionary = data.lastIndexOf('trailer', end);
  const table = /^xref\s+\d+\s+\d+\s+/.test(head.slice(0, 128)) &&
    dictionary > offset && end - dictionary <= 65536 &&
    /\/Root\s+\d+\s+\d+\s+R\b/.test(data.slice(dictionary, end));
  const stream = /^\d+\s+\d+\s+obj\s*<</.test(head.slice(0, 128)) &&
    /\/Type\s*\/XRef\b/.test(head) && /stream(?:\r|\n)/.test(head);
  if (!table && !stream) throw invalid();
}

function attr(tag, key) {
  return tag.attributes[key]?.value;
}

function xmlCheck(name) {
  let root = false;
  let matched = false;
  let depth = 0;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('doctype', () => { throw invalid(); });
  parser.on('error', () => { throw invalid(); });
  parser.on('opentag', tag => {
    depth++;
    if (depth > 128) throw invalid();
    if (depth === 1) {
      if (name === '[Content_Types].xml') root = tag.local === 'Types' && tag.uri === contentNamespace;
      else if (name === '_rels/.rels') root = tag.local === 'Relationships' && tag.uri === relationshipsNamespace;
      else root = tag.local === 'document' && wordNamespaces.has(tag.uri);
    }
    if (depth === 2 && name === '[Content_Types].xml') {
      if (tag.local === 'Override' && tag.uri === contentNamespace &&
          attr(tag, 'PartName') === '/word/document.xml' && attr(tag, 'ContentType') === mainType) matched = true;
    } else if (depth === 2 && name === '_rels/.rels') {
      if (tag.local === 'Relationship' && tag.uri === relationshipsNamespace &&
          mainRelationships.has(attr(tag, 'Type')) &&
          ['word/document.xml', '/word/document.xml'].includes(attr(tag, 'Target')) &&
          [undefined, 'Internal'].includes(attr(tag, 'TargetMode'))) matched = true;
    } else if (depth === 2 && tag.local === 'body' && wordNamespaces.has(tag.uri)) {
      matched = true;
    }
  });
  parser.on('closetag', () => { depth--; });
  let decoder;
  return {
    write(chunk) {
      if (!decoder) {
        const encoding = chunk[0] === 0xff && chunk[1] === 0xfe ? 'utf-16le'
          : chunk[0] === 0xfe && chunk[1] === 0xff ? 'utf-16be' : 'utf-8';
        decoder = new TextDecoder(encoding, { fatal: true });
      }
      parser.write(decoder.decode(chunk, { stream: true }));
    },
    finish() {
      if (!decoder) throw invalid();
      parser.write(decoder.decode()).close();
      if (!root || !matched) throw invalid();
    },
  };
}

function openZip(bytes) {
  return new Promise((resolve, reject) => yauzl.fromBuffer(bytes, {
    lazyEntries: true, strictFileNames: true, validateEntrySizes: true, autoClose: false,
  }, (error, zip) => error ? reject(error) : resolve(zip)));
}

async function validateDocx(bytes) {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) throw invalid();
  const zip = await openZip(bytes);
  const required = new Set(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  const seen = new Set();
  let expanded = 0;

  async function checkEntry(entry) {
    const name = entry.fileName;
    const foldedName = name.toLowerCase();
    const directory = name.endsWith('/');
    const segments = (directory ? name.slice(0, -1) : name).split('/');
    if (seen.has(foldedName) || /[\x00-\x1f\x7f:\\]/u.test(name) ||
        segments.some(part => !part || part === '.' || part === '..') ||
        /(?:^|\/)vbaproject\.bin$/i.test(name) ||
        ((entry.externalFileAttributes >>> 16) & 0o170000) === 0o120000 ||
        (entry.generalPurposeBitFlag & 1) || entry.uncompressedSize > maxEntryBytes) throw invalid();
    seen.add(foldedName);
    expanded += entry.uncompressedSize;
    if (expanded > maxExpandedBytes) throw invalid();
    if (directory && entry.uncompressedSize !== 0) throw invalid();

    const stream = await new Promise((resolve, reject) => zip.openReadStream(entry, (error, value) =>
      error ? reject(error) : resolve(value)));
    const xml = required.has(name) ? xmlCheck(name) : undefined;
    let count = 0;
    let crc = 0;
    for await (const chunk of stream) {
      count += chunk.length;
      if (count > entry.uncompressedSize) throw invalid();
      crc = crc32(chunk, crc);
      xml?.write(chunk);
    }
    if (crc !== entry.crc32 || count !== entry.uncompressedSize) throw invalid();
    if (xml) {
      xml.finish();
      required.delete(name);
    }
  }

  try {
    if (zip.entryCount > maxEntries) throw invalid();
    await new Promise((resolve, reject) => {
      zip.on('error', reject);
      zip.once('end', resolve);
      zip.on('entry', entry => {
        checkEntry(entry).then(() => zip.readEntry()).catch(reject);
      });
      zip.readEntry();
    });
    if (required.size) throw invalid();
  } finally {
    zip.close();
  }
}

function displayFilename(value) {
  let filename = value;
  try {
    filename = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(value, 'latin1'));
  } catch {
    // Preserve filenames sent as Latin-1 by older clients.
  }
  filename = filename.trim();
  if (!filename || filename.length > 200 || /[\/\\\x00-\x1f\x7f]/u.test(filename)) {
    throw uploadError(422, 'Invalid resume filename.');
  }
  return filename;
}

export async function validateResumeContent(bytes, contentType) {
  if (contentType === pdfMime) validatePdf(bytes);
  else if (contentType === docxMime) await validateDocx(bytes);
  else throw invalid();
}

export async function parseResume(req, res) {
  const file = await upload(req, res);
  const originalFilename = displayFilename(file.originalname);
  const extension = path.extname(originalFilename).toLowerCase();
  const pdf = extension === '.pdf' && file.mimetype === pdfMime;
  const docx = extension === '.docx' && file.mimetype === docxMime;
  if (!pdf && !docx) throw uploadError(415, 'Resume must be a PDF or DOCX with a matching media type.');
  try {
    await validateResumeContent(file.buffer, file.mimetype);
  } catch {
    throw uploadError(422, 'Resume document structure is invalid or unsupported.');
  }
  return { bytes: file.buffer, originalFilename, contentType: file.mimetype, sizeBytes: file.size };
}
