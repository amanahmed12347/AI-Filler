# REST API contracts

38 operations. Paths and verbs reflect the supplied inventory. Payload names, codes and defaults are proposed. JSON replies use success (boolean), message (safe string), timestamp (UTC ISO-8601) and optional data. Binary successes stream bytes and binary errors use the envelope. All lists use arrays. Entity fields and constraints are in [database design](05-database-design.md). DTOs use id for public ID, never include storage keys and omit private values except in the private settings DTO. Include revision in profile reads and an ETag on profile-bound responses. If-Match carries the quoted revision where specified. Structured POSTs also bump the profile revision atomically.

Use application/json for JSON bodies and multipart/form-data for uploads. For all routes, 400 covers malformed input/unknown keys/invalid numeric IDs, 403 disallowed caller, 404 missing profile/record where applicable, 405 wrong method, 409 identity conflicts, 412 stale revision, 413 oversize, 415 unsupported media, 422 schema/business validation, 428 missing required revision, 429 capacity limits and 500 sanitized persistence failure. AI routes additionally use 503 missing provider configuration, 502 provider errors and 504 timeout. Return field errors in data with path and safe code. Reserve 200 for successful operations with an envelope or successful bytes.

| Operation | Request beyond path ID | Success response | Route behavior |
|---|---|---|---|
| POST /api/profile | Profile fields, optional projects | 201 profile | Validate create, allocate ID, 409 if singleton exists |
| GET /api/profile | Optional extension projection query | 200 profile or extension DTO | 404 when absent, enforce origin-specific projection |
| PUT /api/profile/{id} | Editable profile fields and optional complete projects array, revision header | 200 profile | Merge supplied keys, allocate IDs for new projects, reject foreign or duplicate IDs, validate result and commit |
| DELETE /api/profile/{id} | Revision header | 200 deletion acknowledgement | Cascade metadata and stage private files for removal |
| GET /api/profile/education | None | 200 ordered records | Resolve singleton owner, empty list allowed |
| POST /api/profile/education | institution and optional entity fields | 201 record | Validate schema, assign numeric ID and owner, bump revision |
| PUT /api/profile/education/{id} | Editable entity fields and revision header | 200 record | Validate merged entity and scope ID by owner, bump revision |
| DELETE /api/profile/education/{id} | Revision header | 200 deletion acknowledgement | Scope ID by owner and bump revision |
| GET /api/profile/experience | None | 200 ordered records | Resolve singleton owner, empty list allowed |
| POST /api/profile/experience | company and jobTitle and optional entity fields | 201 record | Validate schema, assign numeric ID and owner, bump revision |
| PUT /api/profile/experience/{id} | Editable entity fields and revision header | 200 record | Validate merged entity and scope ID by owner, bump revision |
| DELETE /api/profile/experience/{id} | Revision header | 200 deletion acknowledgement | Scope ID by owner and bump revision |
| GET /api/profile/skills | None | 200 ordered records | Resolve singleton owner, empty list allowed |
| POST /api/profile/skills | name and optional entity fields | 201 record | Validate schema, assign numeric ID and owner, bump revision |
| PUT /api/profile/skills/{id} | Editable entity fields and revision header | 200 record | Validate merged entity and scope ID by owner, bump revision |
| DELETE /api/profile/skills/{id} | Revision header | 200 deletion acknowledgement | Scope ID by owner and bump revision |
| GET /api/profile/certifications | None | 200 ordered records | Resolve singleton owner, empty list allowed |
| POST /api/profile/certifications | name and issuer and optional entity fields | 201 record | Validate schema, assign numeric ID and owner, bump revision |
| PUT /api/profile/certifications/{id} | Editable entity fields and revision header | 200 record | Validate merged entity and scope ID by owner, bump revision |
| DELETE /api/profile/certifications/{id} | Revision header | 200 deletion acknowledgement | Scope ID by owner and bump revision |
| GET /api/profile/job-preferences | None | 200 preferences | Resolve singleton owner, return empty defaults |
| PUT /api/profile/job-preferences | Preference fields and revision header | 200 preferences | Validate complete merged object, including location ranks and salary and bump revision |
| GET /api/profile/ethnicity-preference | None | 200 private preference | Resolve singleton owner, return empty defaults |
| PUT /api/profile/ethnicity-preference | Explicit optIn and optional value and revision header | 200 private preference | Require opt-in to store value and erase it on opt-out and bump revision |
| POST /api/profile/photo | Multipart photo and revision header | 200 public photo metadata | Validate file, stage replacement and bump revision |
| GET /api/profile/photo | None | 200 validated image bytes | Private no-store, 404 if missing |
| DELETE /api/profile/photo | Revision header | 200 deletion acknowledgement | Stage removal, clear metadata and bump revision, 404 if absent |
| POST /api/resumes | Multipart resume | 201 resume metadata | One PDF/DOCX ≤ 10 MiB, first becomes primary, reject invalid signature |
| GET /api/resumes | None | 200 ordered metadata list | Only active profile files |
| GET /api/resumes/{id}/download | None | 200 bytes | Owner check, safe attachment filename, private no-store |
| DELETE /api/resumes/{id} | None | 200 deletion acknowledgement | Stage file removal, promote next primary atomically |
| PUT /api/resumes/{id}/primary | None | 200 updated metadata | Owner check and transactional primary swap with conflict retry |
| POST /api/resumes/{resumeId}/parse | Explicit provider consent | 200 draft, revision, expiry and extraction warnings | Validate owner/format, bound text, strict output, 422 on unreadable text or 502 on invalid provider output |
| POST /api/resumes/{resumeId}/apply-extracted-data | Draft token, explicit auto-fill empty basics choice, selected candidate IDs and optional reviewed edits, revision header | 200 import summary and new revision | Validate draft, expiry, owner, file and revision, require approval and commit atomically |
| POST /api/autofill/analyze | Run metadata and bounded fields array | 200 mappings | Project profile by field, validate IDs, eligibility and candidate values |
| GET /api/autofill/health | None | 200 readiness flags | Local service configuration check, no remote request |
| POST /api/agent/chat | Instruction, demo fields, optional job description and bounded history | 200 proposals | Demo allowlist, current values from request, reject unknown or unsafe fields |
| GET /api/agent/health | None | 200 readiness flags | Local service configuration check, no remote request |

The extension projection permits only the registered extension origin and excludes sensitive values, storage metadata and private preferences. Profile editing and resume endpoints require the React origin for mutations. A profile update with projects omitted retains them. Supplying projects replaces the ordered collection under revision control. Bulk import endpoints operate from reviewed candidate IDs and server-side draft state. Mapping and proposal shapes appear in [AI contracts](07-ai-provider-architecture.md).
