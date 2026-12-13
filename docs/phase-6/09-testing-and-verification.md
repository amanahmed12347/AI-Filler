# Testing and verification

| Executed suite | Result |
|---|---|
| Backend npm test | 33 passed, including 16 new AI tests and 17 regressions |
| Backend npm run test:mongo | 2 passed |
| Backend npm run test:models | 11 passed |
| Backend npm run test:profile | 8 passed |
| Backend npm run test:preferences | 8 passed |
| Backend npm run test:resumes | 8 passed |
| Frontend npm test | 1 passed in Edge |
| Live smoke | Loopback startup, liveness, proxy readiness, profile create/delete and empty resume list worked with AI credentials absent. Both AI health paths returned 404 |
| Build and audits | Vite production build passed. Both npm audits reported zero known vulnerabilities |

**71 tests passed**, zero failed, zero skipped and zero blocked. The 16 AI checks used synthetic keys and injected in-memory transports. They covered both request formats, provider selection, structured parsing, missing config, errors, response-size limits, aborts, the bounded OpenRouter compatibility case and redaction. The existing 55 tests covered all 32 business operations and foundation behavior. No live inference, model quality checks or Atlas checks were run.

The isolated Phase 6 replica set used MongoDB 8.0.26 on loopback port 27019 because port 27018 was occupied. Backend and browser services used 8082 and 5173. Phase 6 services stopped, and the existing unrelated listeners were left alone.
