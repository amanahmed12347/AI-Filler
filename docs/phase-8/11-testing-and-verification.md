# Testing and verification

| Executed check | Final result |
|---|---|
| Backend npm test | 38 passed |
| Backend test:mongo | 2 passed |
| Backend test:models | 11 passed |
| Backend test:profile | 8 passed |
| Backend test:preferences | 8 passed |
| Backend test:resumes | 8 passed |
| Backend test:extraction | 7 passed |
| Backend test:autofill | 8 passed |
| Frontend npm test | 1 passed in Edge |
| Proxy smoke, build and audits | No-key startup, proxied health and exact local analysis, Vite build, and both dependency audits passed |

**91 passed**, 0 failed, 0 skipped and 0 blocked in final runs. The eight new tests used real MongoDB and deterministic OpenRouter/Gemini transports. They covered local matching, field and option validation, independent grounding, consent, private projections, health, sanitized provider errors and request disconnects. They verified that analysis did not change saved profile data.

An early autofill run exposed a normalization discrepancy for LinkedIn and GitHub labels. Their space-separated aliases were added and the existing fixture now passes.

Two regression attempts intermittently exited within the existing resume-text test process, including a focused attempt. Phase 8 moved the same bounded parser from shared worker threads to a forked Node process, with IPC and an allowlisted environment. The parser retains the deadline, heap cap, concurrency limit and suppressed logs. The focused extraction suite and the complete final regressions were rerun after this correction.

MongoDB 8.0.26 ran on loopback port 27019 because port 27018 was occupied. Temporary Phase 8 services stopped. No live AI, Atlas or browser form filling was verified. Both npm audits reported zero known vulnerabilities.
