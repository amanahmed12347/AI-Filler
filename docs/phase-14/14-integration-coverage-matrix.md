# Integration coverage matrix

Coverage is recorded by assertion below. Individual workflows share the same isolated fixture profile in the full-system browser scenario.

| Workflow | Modules and operations | Scenario and assertions | Components and outcome |
| --- | --- | --- | --- |
| Startup and connections | Vite, Express, MongoDB, extension. GET readiness and profile availability | Full system exercises offline, remaining offline health, proxy readiness and missing/available profile states | All real. Expected status and workspace navigation verified. |
| React profile and structured records | GET/POST/PUT/DELETE profile and record routes | Full system creates education and embedded project. React regression creates, edits and deletes each group | Real database and DOM. Persisted fixture and existing CRUD verified. |
| Preferences and photo | Profile preference and photo routes | React regression spans ranked preferences, opt-in and clearing, upload, replacement and removal. Full system retains preferences and private photo until cascade | Real browser, database and files. |
| Résumé vault and local preview | Résumé upload, list, download, primary, delete and parse | Full system uploads PDF and DOCX and previews without provider calls. React regression verifies download, primary and individual deletion | Real file parsing and downloads. |
| Approved résumé extraction | Parse generate and apply-extracted-data | Full system blocks processing until consent, reviews a skill, imports it and checks MongoDB. Private label is scrubbed and embedded instructions remain document data | OpenRouter transport mocked. Real parser, validation and import transaction. Gemini mock coverage is backend-side. |
| Direct matches and freshness | Extension, profile availability and analyzer | Native field writes and React state verified. Updated phone invalidates the open review and a new scan obtains the changed value | Real browser DOM and backend. No provider call. |
| Advanced and dynamic fields | Extension, analyzer and local fixture | Radio, checkbox, accessible dropdown and nested open roots verified. A replacement node and newly inserted control remain untouched | Real browser. Fixture-safe patterns only. |
| AI mapping and assistant | Analyzer, agent chat and provider health | Browser checks independent consent, unresolved-only mapping, generated review, edit, reject and approved value | Mocked OpenRouter transport. Real backend validation, UI review and browser writes. |
| Stop, Retry and Clear | Browser content and worker coordination | Browser holds first real write acknowledgement, triggers Stop and checks later fields, manual values and partial counters. Retry and Clear preserve page values | Actual extension and DOM. Only the acknowledgement scheduling is controlled in the test. |
| Lifecycle and restart | Worker restart, records, storage and connection status | Foundation browser verifies worker suspension and tab invalidation. Full system restarts Express and compares metadata and file hashes | Actual Chromium, Express, MongoDB and private files. |
| Cascade deletion | React DELETE profile, readiness and storage | Full system verifies profile availability is false, rejects a pending fill, checks all fixture collections and private files | Real isolated data and disk. Startup reconciliation has dedicated backend regression coverage. |
| Accessibility and scope | React and popup | Existing responsive widths, keyboard focus, dialog Escape, 200 percent zoom, popup labels and unsupported fixture checks | Real Edge and Chromium. Full screen-reader and native toolbar remain manual. |

All rows refer to the full-system Chromium scenario, the React workspace regression, the unpacked foundation browser test, or an explicitly named backend regression. No external recruitment site or live AI provider was involved.
