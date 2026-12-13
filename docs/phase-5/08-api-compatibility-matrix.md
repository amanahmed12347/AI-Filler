# API compatibility matrix

The controller is backend/src/modules/resumes/routes.js. Storage uses the shared private file service. Metadata mutations use the existing profile-scoped transaction helper. All successes except download use the existing JSON envelope and numeric IDs. All operations apply ownership and loopback controls and omit private paths and fields.

| Operation | Request | Success | Route failures | Persistence and storage | Primary behavior | Verification |
|---|---|---|---|---|---|---|
| POST /api/resumes | Multipart resume | 201 metadata | 400, 403, 404, 413, 415, 422, 500 | Validate, stage, create owned record; clean failed candidates | First becomes primary | Formats, boundary, failures and concurrency |
| GET /api/resumes | No body | 200 ordered DTO array | 403, 404, 500 | Owned metadata lookup only | Returns saved flags | Empty, order and exclusion |
| GET /api/resumes/{id}/download | Positive safe integer | 200 exact attachment bytes | 400, 403, 404, 500 | Owned metadata, checked file stream | No change | Checksums, headers and missing file |
| DELETE /api/resumes/{id} | Positive safe integer | 200 JSON acknowledgement | 400, 403, 404, 500 | Remove owned record, clean associated file after commit | Promote newest if necessary | Promotion, races and cleanup |
| PUT /api/resumes/{id}/primary | Positive safe integer | 200 updated metadata | 400, 403, 404, 409, 500 | Owned transaction swaps flags, no file mutation | One primary maximum | Concurrent switching and rollback |

Unsupported methods on implemented paths return 405. Physical cleanup can be pending after metadata deletion. Archive checks assess structural format only. The [test report](09-testing-and-verification.md) records executed evidence.
