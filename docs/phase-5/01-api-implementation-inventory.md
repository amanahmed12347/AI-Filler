# API implementation inventory

Phase 5 implements five resume-vault operations. Together with [Phase 3](../phase-3/10-api-compatibility-matrix.md) and [Phase 4](../phase-4/08-api-compatibility-matrix.md), the cumulative inventory is **32 of 38** business APIs.

| Method | Path | Result |
|---|---|---|
| POST | /api/resumes | Create resume from a validated PDF or DOCX |
| GET | /api/resumes | List owned metadata |
| GET | /api/resumes/{id}/download | Download original private bytes |
| DELETE | /api/resumes/{id} | Remove metadata, promote primary if needed, clean up file |
| PUT | /api/resumes/{id}/primary | Select or retain primary resume |

The two extraction/import paths are Phase 7. Operational probes are excluded from the business count.
