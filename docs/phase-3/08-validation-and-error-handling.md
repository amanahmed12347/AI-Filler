# Validation and error handling

Express handles parser errors and the 32 KiB body limit. Profile request validation enforces JSON objects, approved field names, scoped IDs, and quoted revisions. It rejects protected fields and nested operator keys. Mongoose rules enforce allowed field types, date ordering, lengths and schema consistency. All mutations require the configured local Origin. Host and CORS checks remain in the app factory.

Errors use the existing JSON envelope. Codes include 400 for malformed input and unknown inputs, 403 for caller or projection, 404 for missing resources, 405 for wrong methods, 409 for uniqueness, 412 for stale revision, 413 for oversized JSON, 415 for media, 422 for invalid records, 428 for a missing revision and 500 for unexpected backend failures. Field errors include field path and a safe code. Raw database diagnostics are excluded.
