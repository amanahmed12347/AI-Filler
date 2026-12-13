# API compatibility matrix

Controller for every row is backend/src/modules/profile/preferences.js. Each route verifies singleton ownership. Mutations verify local Origin and If-Match. Except binary GET, responses use the established success/message/data/timestamp envelope. Standard failures include 403 for forbidden callers, 404 for missing owners, 405 on unsupported methods and sanitized 500 errors. Writes additionally use 400 for malformed requests, 412 for stale revision, 415 for wrong media and 428 for a missing revision.

| Operation | Request and success | Service and persistence | File effects and privacy | Additional errors | Evidence |
|---|---|---|---|---|---|
| GET /api/profile/job-preferences | No body, 200 saved DTO or four empty arrays | Owned JobPreferences lookup | Ordinary DTO excludes private fields | Common errors | Defaults and saved read |
| PUT /api/profile/job-preferences | JSON documented fields, 200 saved DTO | Transactional updateJobPreferences, preserves ID | No file operation | 422 domain validation, 413 limit | Merge, priorities, race |
| GET /api/profile/ethnicity-preference | No body, 200 restricted consent DTO | Owned private selection plus toPrivatePreference | Origin/fetch context and no-store | Common errors | Restriction and authorized read |
| PUT /api/profile/ethnicity-preference | JSON optIn and optional value, 200 restricted DTO | Transactional setPrivatePreference | Stores only explicit values; clears on opt-out | 422 consent/schema, 413 limit | Consent and withdrawal |
| POST /api/profile/photo | Multipart photo, 200 safe metadata | createPhotoService plus revision-checked profile update | Bounded staged JPEG/PNG, cleanup after commit | 413 size, 422 content | Bytes, validation and replacement |
| GET /api/profile/photo | No body, 200 image bytes | Owned metadata plus bounded private read | Inline and no-store | 404 missing bytes or metadata | Exact binary comparison |
| DELETE /api/profile/photo | If-Match, 200 acknowledgement | Transactional metadata clear plus cleanup | Only owned generated file | 404 missing metadata | Repeat delete and missing bytes |

All seven rows are implemented and exercised by verification/preferences.integration.js. Old-file cleanup can be deferred after filesystem faults. Profile deletion still has no resume-file integration.
