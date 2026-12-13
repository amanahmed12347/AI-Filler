# API integration matrix

| Operation | Consumer | Verification |
| --- | --- | --- |
| POST /api/profile | Profile overview | Workspace browser integration |
| GET /api/profile | Profile overview | Workspace browser integration |
| PUT /api/profile/{id} | Profile overview | Workspace browser integration |
| DELETE /api/profile/{id} | Profile overview | Workspace browser integration |
| GET /api/profile/education | Profile records | Workspace browser integration |
| POST /api/profile/education | Profile records | Workspace browser integration |
| PUT /api/profile/education/{id} | Profile records | Workspace browser integration |
| DELETE /api/profile/education/{id} | Profile records | Workspace browser integration |
| GET /api/profile/experience | Profile records | Workspace browser integration |
| POST /api/profile/experience | Profile records | Workspace browser integration |
| PUT /api/profile/experience/{id} | Profile records | Workspace browser integration |
| DELETE /api/profile/experience/{id} | Profile records | Workspace browser integration |
| GET /api/profile/skills | Profile records | Workspace browser integration |
| POST /api/profile/skills | Profile records | Workspace browser integration |
| PUT /api/profile/skills/{id} | Profile records | Workspace browser integration |
| DELETE /api/profile/skills/{id} | Profile records | Workspace browser integration |
| GET /api/profile/certifications | Profile records | Workspace browser integration |
| POST /api/profile/certifications | Profile records | Workspace browser integration |
| PUT /api/profile/certifications/{id} | Profile records | Workspace browser integration |
| DELETE /api/profile/certifications/{id} | Profile records | Workspace browser integration |
| GET /api/profile/job-preferences | Job preferences | Workspace browser integration |
| PUT /api/profile/job-preferences | Job preferences | Workspace browser integration |
| GET /api/profile/ethnicity-preference | Private preference | Workspace browser integration |
| PUT /api/profile/ethnicity-preference | Private preference | Workspace browser integration |
| POST /api/profile/photo | Profile photo | Workspace browser integration |
| GET /api/profile/photo | Profile photo | Workspace browser integration |
| DELETE /api/profile/photo | Profile photo | Workspace browser integration |
| POST /api/resumes | Résumé vault | Workspace browser integration |
| GET /api/resumes | Résumé vault | Workspace browser integration |
| GET /api/resumes/{id}/download | Résumé vault | Workspace browser integration |
| DELETE /api/resumes/{id} | Résumé vault | Backend integration. Browser verified profile cascade. |
| PUT /api/resumes/{id}/primary | Résumé vault | Workspace browser integration |
| POST /api/resumes/{resumeId}/parse | Résumé review | Workspace browser integration |
| POST /api/resumes/{resumeId}/apply-extracted-data | Résumé review | Workspace browser integration |
| POST /api/autofill/analyze | Demo analysis | Workspace browser integration |
| GET /api/autofill/health | Demo analysis | Workspace browser integration |
| POST /api/agent/chat | Demo assistant | Workspace browser integration |
| GET /api/agent/health | Demo assistant | Workspace browser integration |

Project changes use the profile PUT. Connection status uses the operational readiness endpoint outside the business count. The browser uses a mocked OpenRouter transport for extraction and assistant processing and runs autofill locally. Both mock provider adapters and externally authorized autofill are exercised by backend regression tests.
