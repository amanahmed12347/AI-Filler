# Testing and verification

Phase 3 used MongoDB Community 8.0.26 on loopback port 27019 with an ignored, separate data directory. The existing listener on 27018 was left alone. The model and HTTP suites created and dropped uniquely named synthetic databases.

| Check | Result |
|---|---|
| Backend npm test | 17 passed, including 16 regressions and one new Atlas configuration test |
| Backend npm run test:mongo | 2 passed |
| Backend npm run test:models | 11 passed |
| Backend npm run test:profile | 8 passed, exercising all 20 operations |
| Frontend npm test | 1 passed in Edge, including proxy, design tokens and keyboard check |
| Startup and proxy | Express liveness and Vite-proxied readiness returned 200. Synthetic profile POST, GET and DELETE worked through Vite |
| Build and audits | Vite production build passed. Both npm audits reported zero known vulnerabilities |

Final result is 39 passed, 0 failed, 0 skipped and 0 blocked tests. The HTTP suite exercised ownership, races, stale revisions, rollback, malformed inputs, ID retirement and sanitized errors. Atlas connectivity was unverified. No AI-provider calls were scheduled. The Phase 2 process restart check was not repeated, and the model regression did check persistence across a fresh connection.

The tests default to the Phase 1 local port. Set MONGODB_LOCAL_PORT in a test terminal to select a separate local replica-set port. See the [startup instructions](../../README.md).
