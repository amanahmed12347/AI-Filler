# API compatibility matrix

All 20 rows are implemented. Controllers are in backend/src/modules/profile/routes.js. The service column refers to backend/src/db/persistence.js and the module's singleton lookup. All successes use the existing envelope with UTC timestamp, revision ETag and public DTO or delete acknowledgement. Public IDs are allocated only on create and preserved on update. All rows omit internal identifiers and private metadata. The test names below refer to verification/profile.integration.js. All rows also apply common 403 and sanitized 500 handling. JSON writes apply 413. Remaining limitations include extension projection authorization and physical-file staging for profile deletion.

| Operation | Controller | Service / database operation | Request | Success | Route errors | Test evidence |
|---|---|---|---|---|---|---|
| GET /api/profile | UserProfile read handler | findOne | None | 200 envelope | 404 | profile lifecycle |
| POST /api/profile | UserProfile create handler | createProfile | JSON fields | 201 envelope | 400, 409, 415, 422 | profile lifecycle |
| PUT /api/profile/{id} | UserProfile update handler | updateProfile | ID, If-Match, JSON fields | 200 envelope | 400, 404, 412, 415, 422, 428 | profile lifecycle |
| DELETE /api/profile/{id} | UserProfile delete handler | deleteProfileMetadata | ID and If-Match | 200 envelope | 400, 404, 412, 428 | profile lifecycle |
| GET /api/profile/education | Education read handler | listOwned | None | 200 envelope | 404 | education CRUD |
| POST /api/profile/education | Education create handler | withProfileWrite/create | JSON fields | 201 envelope | 400, 409, 415, 422, 404 | education CRUD |
| PUT /api/profile/education/{id} | Education update handler | withProfileWrite/update | ID, If-Match, JSON fields | 200 envelope | 400, 404, 412, 415, 422, 428 | education CRUD |
| DELETE /api/profile/education/{id} | Education delete handler | withProfileWrite/remove | ID and If-Match | 200 envelope | 400, 404, 412, 428 | education CRUD |
| GET /api/profile/experience | WorkExperience read handler | listOwned | None | 200 envelope | 404 | experience CRUD |
| POST /api/profile/experience | WorkExperience create handler | withProfileWrite/create | JSON fields | 201 envelope | 400, 409, 415, 422, 404 | experience CRUD |
| PUT /api/profile/experience/{id} | WorkExperience update handler | withProfileWrite/update | ID, If-Match, JSON fields | 200 envelope | 400, 404, 412, 415, 422, 428 | experience CRUD |
| DELETE /api/profile/experience/{id} | WorkExperience delete handler | withProfileWrite/remove | ID and If-Match | 200 envelope | 400, 404, 412, 428 | experience CRUD |
| GET /api/profile/skills | Skill read handler | listOwned | None | 200 envelope | 404 | skills CRUD |
| POST /api/profile/skills | Skill create handler | withProfileWrite/create | JSON fields | 201 envelope | 400, 409, 415, 422, 404 | skills CRUD |
| PUT /api/profile/skills/{id} | Skill update handler | withProfileWrite/update | ID, If-Match, JSON fields | 200 envelope | 400, 404, 412, 415, 422, 428 | skills CRUD |
| DELETE /api/profile/skills/{id} | Skill delete handler | withProfileWrite/remove | ID and If-Match | 200 envelope | 400, 404, 412, 428 | skills CRUD |
| GET /api/profile/certifications | Certification read handler | listOwned | None | 200 envelope | 404 | certifications CRUD |
| POST /api/profile/certifications | Certification create handler | withProfileWrite/create | JSON fields | 201 envelope | 400, 409, 415, 422, 404 | certifications CRUD |
| PUT /api/profile/certifications/{id} | Certification update handler | withProfileWrite/update | ID, If-Match, JSON fields | 200 envelope | 400, 404, 412, 415, 422, 428 | certifications CRUD |
| DELETE /api/profile/certifications/{id} | Certification delete handler | withProfileWrite/remove | ID and If-Match | 200 envelope | 400, 404, 412, 428 | certifications CRUD |
