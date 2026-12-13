import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { docxMime, pdfMime, validateResumeContent } from '../format.js';
import { prepareText } from './text.js';

async function readPdf(bytes) {
  const parser = new PDFParse({
    data: new Uint8Array(bytes), isEvalSupported: false, stopAtErrors: true,
    useSystemFonts: false, disableFontFace: true, verbosity: 0,
  });
  try {
    const { total } = await parser.getInfo();
    if (!Number.isSafeInteger(total) || total < 1 || total > 100) throw new Error();
    const result = await parser.getText();
    return result.pages.map(page => page.text).join('\n');
  } finally {
    await parser.destroy();
  }
}

process.once('message', async ({ bytes, contentType }) => {
  let result = null;
  try {
    await validateResumeContent(bytes, contentType);
    if (contentType === pdfMime) result = prepareText(await readPdf(bytes));
    else if (contentType === docxMime) {
      const extracted = await mammoth.extractRawText({ buffer: bytes }, { externalFileAccess: false });
      result = prepareText(extracted.value);
    }
  } catch {
    // Send no parser details, paths or raw text when extraction fails.
  }
  process.send(result, () => process.disconnect());
});
