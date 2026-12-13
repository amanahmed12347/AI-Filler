# API implementation inventory

Phase 4 adds seven business operations. The [Phase 3 matrix](../phase-3/10-api-compatibility-matrix.md) covers 20 prior operations. The cumulative count is **27 of 38**.

| Method | Path | Behavior |
|---|---|---|
| GET | /api/profile/job-preferences | Return saved preferences or empty collection defaults |
| PUT | /api/profile/job-preferences | Create or update singleton preferences |
| GET | /api/profile/ethnicity-preference | Return the restricted consent projection |
| PUT | /api/profile/ethnicity-preference | Store explicit consent or clear the private value |
| POST | /api/profile/photo | Upload or replace a validated photo |
| GET | /api/profile/photo | Return private image bytes |
| DELETE | /api/profile/photo | Clear metadata and remove the associated file |

Operational probes remain outside the count. See the [implementation matrix](08-api-compatibility-matrix.md).
