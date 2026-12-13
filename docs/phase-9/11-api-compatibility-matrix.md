# API compatibility matrix

| Operation | Request | Success | Error and compatibility notes |
| --- | --- | --- | --- |
| POST /api/agent/chat | JSON, exact dashboard Origin, bounded form snapshot and explicit provider/model consent | 200 standard envelope with intent and proposals | 400 invalid request shape, 403 origin or authorization, 404 missing profile, 415 wrong content type, 422 invalid fields or input, 502 malformed or invalid provider output, 503 unavailable configuration, 504 provider timeout |
| GET /api/agent/health | No body | 200 standard envelope with local configuration flags | Common global origin policy, method enforcement; no provider I/O |
| Prior 36 operations | Existing request shapes, multipart fields and revision headers | Existing envelopes or binary data | Kept existing routes. Shared autofill helpers preserve Phase 8 defaults. |

For the complete route-by-route request and response matrix, including existing APIs, see the [38-operation inventory](12-complete-backend-api-inventory.md). Invalid JSON, payload limits, blocked origins and unexpected server errors use existing application middleware. [Baseline contract](../phase-0/06-api-contracts.md)
