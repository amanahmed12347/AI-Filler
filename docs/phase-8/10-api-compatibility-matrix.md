# API compatibility matrix

| Operation | Request and result | Profile/provider and authorization | Errors and evidence |
|---|---|---|---|
| POST /api/autofill/analyze | Bounded field snapshots, optional provider/model consent, 200 ordered mappings and provider | Read current profile and minimal related data. Local exact checks available. Unresolved requests call one configured provider only after explicit request authorization. Validate sources, options, scores and statuses independently | 400 invalid object/keys, 403 caller/consent mismatch, 404 missing owner, 413 body cap, 415 content type, 422 metadata/context invalid, 429 rate/quota, 502 upstream/schema, 503 config, 504 timeout, 499 cancellation hint and sanitized 500. Tested real MongoDB and both mocked provider paths |
| GET /api/autofill/health | No body, 200 module/configuration state | Offline lookup only, no profile read and no provider request | Caller protections and offline/missing/invalid/configured scenarios verified |

The cumulative inventory is **36 of 38**. [Phase 7 matrix](../phase-7/11-api-compatibility-matrix.md) covers the previous two additions. Actual browser form detection and application are later phases.
