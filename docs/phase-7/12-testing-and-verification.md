# Testing and verification

| Executed suite | Result |
|---|---|
| Backend npm test | 38 passed, including five new real local extraction checks |
| Backend test:mongo | 2 passed |
| Backend test:models | 11 passed |
| Backend test:profile | 8 passed |
| Backend test:preferences | 8 passed |
| Backend test:resumes | 8 passed |
| Backend test:extraction | 7 passed against real MongoDB with synthetic resumes and mock provider transports |
| Frontend npm test | 1 passed in Edge |
| Live smoke | Startup without AI credentials, liveness, proxied readiness, profile CRUD, resume list and parse ownership error worked |
| Build and audits | Vite production build passed. Both npm audits reported zero known vulnerabilities |

**83 passed**, 0 failed, 0 skipped and 0 blocked. Local extraction checked multi-page PDF text and order, real DOCX paragraphs and tables, accents, image-only files, empty and malformed files, an encryption marker, the page cap, cancellation and Unicode text bounds. API tests exercised both provider paths, the consent preview, exclusion of stored private data, safe failure responses, draft validation and proof of rollback and duplicate control against persisted database state.

MongoDB 8.0.26 ran on loopback port 27019 because 27018 was already occupied. Phase 7 services stopped. Live provider, model accuracy and Atlas tests remain unverified.
