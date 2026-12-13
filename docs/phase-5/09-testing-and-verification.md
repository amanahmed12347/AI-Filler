# Testing and verification

| Executed check | Result |
|---|---|
| Backend npm test | 17 passed |
| Backend npm run test:mongo | 2 passed |
| Backend npm run test:models | 11 passed |
| Backend npm run test:profile | 8 passed |
| Backend npm run test:preferences | 8 passed |
| Frontend npm test | 1 passed in Edge |
| Backend npm run test:resumes | 8 passed across all five vault operations |
| Live smoke | Loopback liveness and Vite proxy readiness returned 200. Synthetic profile and vault list worked through the proxy |
| Build and audits | Vite production build passed and both npm audits reported zero known vulnerabilities |

Final automated count **55 passed**, 0 failed, 0 skipped and 0 blocked. The eight new tests used real MongoDB, disposable storage directories, synthetic PDF and compressed DOCX fixtures, and verified the inclusive 10 MiB boundary. Download SHA-256 hashes matched the uploaded bytes. Malformed format tests covered ZIP paths, duplicates, expansion claims, corruption and DTD rejection. The suite verified first primary assignment, race safety, primary promotion, rollback, missing files, a real storage failure and pending cleanup.

The restart test closed the backend listener and Mongoose connection, reopened them against the same isolated MongoDB and private root, verified both document hashes and primary status, then confirmed ID continuity. It also verified startup removal of stale unreferenced bytes and a temporary entry while preserving an aged referenced file.

MongoDB 8.0.26 ran on isolated loopback port 27019 because port 27018 was in use. The default is unchanged. Phase 5-owned services stopped and synthetic test databases and temporary storage were removed. Live Atlas and future AI features remain unverified.
