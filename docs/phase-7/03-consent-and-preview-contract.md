# Consent and preview contract

Use POST /api/resumes/{resumeId}/parse with JSON and the configured local Origin. The preview request is `{"mode":"preview"}`. It runs local extraction only and returns mode, resumeId, revision, provider/model, configuration state, text, warnings, expiry, limit and one-use previewToken. It works without AI configuration.

After the user reads the preview and authorizes external processing, send `{"mode":"generate","previewToken":"<preview token>","consent":true}`. Optional permittedText may remove characters from the original preview while retaining their order. It cannot add or reorder content. The token binds the owner, resume file key, profile revision, provider and model for ten minutes. Declining or ignoring consent leaves ordinary vault behavior intact. Failed provider attempts require a fresh preview.

Phase 10 should present a copy of the exact outbound document text, a provider/model disclosure, warning badges for omissions/truncation, and separate consent and cancel controls. Show loading and errors without logging or retaining text in browser storage.
