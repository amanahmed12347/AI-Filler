# API implementation inventory

Phase 3 implements 20 of 38 business operations. The profile module mounts at /api/profile. GET and POST use the collection paths below. PUT and DELETE append a positive numeric ID.

| Resource | Path | Implemented methods |
|---|---|---|
| profile | /api/profile | GET, POST, PUT, DELETE |
| education | /api/profile/education | GET, POST, PUT, DELETE |
| experience | /api/profile/experience | GET, POST, PUT, DELETE |
| skills | /api/profile/skills | GET, POST, PUT, DELETE |
| certifications | /api/profile/certifications | GET, POST, PUT, DELETE |

Projects are embedded and use profile POST/PUT. Operational health remains outside this count. See the [per-operation matrix](10-api-compatibility-matrix.md).
