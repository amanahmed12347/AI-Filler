# Validation and security

Express applies the existing Host, Origin, Helmet, CORS and JSON limits. Preference validators reject unknown and protected fields, enforce consent, and delegate domain limits to Mongoose. Job and private preference updates and photo mutations require If-Match. API errors use the standard JSON envelope and redact internal storage identifiers and diagnostics. Private preference and photo responses use no-store.

JPEG and PNG are the only supported media. Body-size checks, decoder verification, pixel limits and generated storage identifiers defend the file boundary. The private storage configuration rejects paths under the frontend and directory links. Tests used synthetic buffers and isolated loopback MongoDB. No live Atlas or AI-provider calls were made. This single-user setup relies on a trusted local OS account.
