# Resume upload and validation

Send multipart/form-data with one file part named resume and the configured local Origin. The supported filename suffix and declared MIME must match PDF or DOCX. The inclusive maximum is 10 MiB. The basename is stored as display metadata, supports UTF-8/Latin-1 input, rejects control characters and is never used as a path. Repeated filenames create independent records.

PDF inspection checks the exact header, final EOF/startxref and position of a cross-reference table with a root trailer or an XRef stream. It rejects an encryption marker and plainly invalid structure. It is a bounded format check, not a complete PDF parser or malware scanner.

DOCX validation uses yauzl for bounded ZIP traversal and saxes for structural XML checks. The package must include [Content_Types].xml, _rels/.rels and word/document.xml with the expected Office content type, relationship and document/body elements. It checks CRC and sizes while consuming entries, caps the archive at 512 entries, 16 MiB per entry and 64 MiB expanded, rejects unsafe or duplicate paths, encryption, symbolic links and standard macro project parts, and forbids DTDs in the inspected XML. There is no extraction, content execution or text import.

Example: submit fictional file `sample.pdf` as `application/pdf`. A 201 response includes the metadata listed in [listing and download](04-resume-listing-and-download.md).
