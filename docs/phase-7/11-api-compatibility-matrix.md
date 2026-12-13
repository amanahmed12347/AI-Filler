# API compatibility matrix

| Operation | Request | Successful data | Ownership, provider and persistence | Status and evidence |
|---|---|---|---|---|
| POST /api/resumes/{resumeId}/parse | JSON preview mode, or generate mode with consent, previewToken and optional permittedText | 200 local preview or validated extracted draft, warnings, revision and scoped token | Owned vault file only. Preview is local. Generate calls one selected provider with authorized text. No saved records modified | 400 invalid input, 403 caller/consent, 404 missing owner/resume/file, 409 token, 412 stale revision, 415 media, 422 extraction, 429 capacity/rate, 502 output/upstream, 503 config, 504 deadline. Tested actual PDF/DOCX, mocked providers and protected fields |
| POST /api/resumes/{resumeId}/apply-extracted-data | JSON draftToken, approve, approvals, optional autoFillEmptyBasics/rejectedIds and quoted If-Match | 200 receipt with import counts, duplicates skipped and revision | Same profile/resume/revision. No provider call. Transaction appends approved data and preserves existing records | 400 invalid selection, 403 caller/approval, 404 missing ownership, 409 replay/relatedness, 412 stale, 415 media, 422 invalid review, 428 missing revision, sanitized 500. Tested append, conflict, replay, duplicate and rollback |

Preview is a mode on the existing parse operation. Only two operations were added. The cumulative inventory is **34 of 38**, following [Phase 5](../phase-5/08-api-compatibility-matrix.md). Autofill and assistant operations remain later phases.
