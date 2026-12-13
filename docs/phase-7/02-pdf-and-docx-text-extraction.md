# PDF and DOCX text extraction

pdf-parse 2.4.5 reads visible text in PDF page order, with script evaluation disabled. Document handles are destroyed in a finally block. Mammoth 1.13.1 reads raw text from DOCX, with external file access disabled. Paragraphs, headings, lists and table-cell text are read in document order where represented as text.

The worker reuses Phase 5 PDF/DOCX format checks, including DOCX path and ZIP expansion protections. Existing file cap is 10 MiB. Each local worker has a ten-second deadline, V8 heap limits and a 100-page PDF limit. Two worker slots are available per process. Workers terminate on completion, failure or cancellation. Empty, malformed, password-protected, scanned and image-only resumes without readable text return 422. No OCR is involved.

Text is NFC-normalized, with line endings and inline whitespace standardized. Obvious labeled sensitive lines are omitted. The result is capped at 12,000 Unicode code points and emits TEXT_TRUNCATED when required. PDF layout can affect reading order, and DOCX extraction does not recreate visual table layout or list styling. Text extraction is not visual reconstruction.

[pdf-parse documentation](https://github.com/mehmet-kozan/pdf-parse) · [Mammoth documentation](https://github.com/mwilliamson/mammoth.js)
