# Testing and verification

Verified on December 10, 2026 with MongoDB 8.0.26 and Mongoose 9.13.4. The run used a separate ignored `.local/phase-2-mongo-data` directory and loopback port 27018. The integration suites created and dropped UUID-named databases containing synthetic data only.

| Command or check | Final result |
|---|---|
| Backend npm test | 16 passed. 11 Phase 1 regressions and 5 schema/validation tests. |
| Backend npm run test:models | 11 passed on the real replica set. All eight entities, updates/deletes, relationships, ordering, 40 concurrent allocations, constraint violations, rollback, privacy, cascade and primary switch. |
| Backend npm run test:mongo | 2 passed from Phase 1. |
| Frontend npm test | 1 passed from Phase 1. Live proxy, React, CSS and keyboard check in Edge. |
| Live probes | Liveness and readiness 200, proxied readiness 200 and business profile path 404. All three processes were bound to 127.0.0.1. |
| MongoDB restart check | A synthetic profile, owned skill and counter survived process shutdown and restart. The next skill received ID 2. The disposable database was dropped. Liveness remained 200 while readiness returned 503 during shutdown and then recovered to 200 through Vite. |
| Frontend npm run build | Passed. 18 modules transformed. |
| Both npm audits | Zero known vulnerabilities reported. |
| Shutdown | Express closed HTTP and Mongoose, Vite exited on Ctrl+C, and MongoDB logged exit code 0. |

Final automated total is 30 passed, 0 failed, 0 skipped and 0 blocked. The initial live run failed eight cases due to nullable string casting. The cast now preserves null on optional strings and the rerun passed. Business API behavior, file operations, AI and the extension remain unverified for later phases.

Use the [local startup instructions](../../README.md), with a dedicated test storage directory. Run the scripts from backend or use the portable npm CLI from the project root with `--prefix backend`.
