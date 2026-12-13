# Testing and verification

Verified December 11, 2026 with synthetic fixtures, a dedicated local MongoDB replica set and mocked provider transports.

| Command or check | Passed |
| --- | ---: |
| Backend npm test, including bounded local document extraction | 38 |
| Backend test:mongo | 2 |
| Backend test:models | 11 |
| Backend test:profile | 8 |
| Backend test:preferences | 8 |
| Backend test:resumes | 8 |
| Backend test:extraction | 7 |
| Backend test:autofill | 8 |
| Backend test:agent | 8 |
| Frontend npm test | 1 |
| Total | 99 |

Zero failed, skipped, canceled or blocked scheduled tests. Agent tests covered authoritative old values, both providers, read-only behavior, exact options, generated wording, grounded answers, restricted fields, consent and limits, local clarification and unsupported requests, invalid JSON and schema, sanitized provider failures and cancellation. Earlier bounded document extraction and approved import passed, including real PDF and DOCX fixtures. Vite proxy requests succeeded for assistant health, autofill health and database readiness with no provider keys. The React production build succeeded. Both npm audits reported zero vulnerabilities.

Live provider connectivity, quota and model accuracy, Atlas, and browser form detection and application remain unverified. The frontend browser test exercises the existing connection-status page and Vite proxy. [Assistant integration suite](../../backend/verification/agent.integration.js)
