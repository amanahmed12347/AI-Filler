import { crc32, deflateRawSync } from 'node:zlib';

export function pdfFixture(size) {
  const header = '%PDF-1.4\n';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>\nendobj\n',
  ];
  let current = header;
  const offsets = [];
  for (const object of objects) {
    offsets.push(current.length);
    current += object;
  }
  function tail(offset) {
    return 'xref\n0 4\n0000000000 65535 f \n' +
      offsets.map(item => String(item).padStart(10, '0') + ' 00000 n \n').join('') +
      'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n';
  }
  if (!size) return Buffer.from(current + tail(current.length));
  const extra = size - current.length - tail(size).length;
  if (extra < 2) throw new Error('Fixture size is too small.');
  const padded = current + '%' + 'a'.repeat(extra - 2) + '\n';
  return Buffer.from(padded + tail(padded.length));
}

export const officeParts = {
  '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fictional fixture</w:t></w:r></w:p></w:body></w:document>',
};

export function zipFixture(parts = officeParts, { corrupt = false, unsupportedSize = false, compressed = false } = {}) {
  const local = [];
  const central = [];
  let offset = 0;
  let directoryBytes = 0;
  for (const [name, body] of Object.entries(parts)) {
    const filename = Buffer.from(name);
    const data = Buffer.from(body);
    const stored = compressed ? deflateRawSync(data) : data;
    const method = compressed ? 8 : 0;
    const header = Buffer.alloc(30);
    const directory = Buffer.alloc(46);
    const checksum = corrupt ? 0 : crc32(data);
    const size = unsupportedSize ? 17 * 1024 * 1024 : data.length;

    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(stored.length, 18);
    header.writeUInt32LE(size, 22);
    header.writeUInt16LE(filename.length, 26);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(method, 10);
    directory.writeUInt32LE(checksum, 16);
    directory.writeUInt32LE(stored.length, 20);
    directory.writeUInt32LE(size, 24);
    directory.writeUInt16LE(filename.length, 28);
    directory.writeUInt32LE(offset, 42);

    local.push(header, filename, stored);
    central.push(directory, filename);
    offset += header.length + filename.length + stored.length;
    directoryBytes += directory.length + filename.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(directoryBytes, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}
