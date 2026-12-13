# Complete backend API inventory

**38 of 38 planned business operations implemented.** Braced parameters mark public route identifiers. Operational GET /api/health and GET /api/ready, automatic HEAD and OPTIONS, and the preview mode of parse are outside this count.

| Operation | Request | Successful response | Behavior |
| --- | --- | --- | --- |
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
| POST /api/resumes/{resumeId}/parse | JSON mode preview or mode generate, explicit consent and previewToken, optional permittedText | 200 permitted text preview or validated draft | Only generate contacts one authorized provider |
| POST /api/resumes/{resumeId}/apply-extracted-data | draftToken, approve, approvals, optional autoFillEmptyBasics and rejectedIds, quoted If-Match | 200 transactional import receipt | Import appends reviewed data and preserves existing profile values |
| POST /api/autofill/analyze | JSON fields array, optional authorization naming provider/model | 200 ordered mappings, optional provider | Read-only exact mapping or consented provider analysis |
| GET /api/autofill/health | None | 200 local readiness flags | Offline, no provider call |
| POST /api/agent/chat | JSON message, formContext and provider/model authorization, optional jobDescription and history | 200 intent and validated pending proposals | Read-only, exact dashboard Origin and no automatic application |
| GET /api/agent/health | None | 200 local readiness flags | Offline, no owner or provider call |

For detailed runtime contracts and verification, see the compatibility matrices for [profile](../phase-3/10-api-compatibility-matrix.md), [preferences and photo](../phase-4/08-api-compatibility-matrix.md), [vault](../phase-5/08-api-compatibility-matrix.md), [resume extraction](../phase-7/11-api-compatibility-matrix.md), [autofill](../phase-8/10-api-compatibility-matrix.md) and [assistant](11-api-compatibility-matrix.md). [Approved 38-operation baseline](../phase-0/06-api-contracts.md)
