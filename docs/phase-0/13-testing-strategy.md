# Testing strategy

Use synthetic profiles, PDFs/DOCX, mocked providers and synthetic HTML fixtures. Use disposable local MongoDB replica-set data for integration, Node test runner and HTTP tests, proposed React component harness, and Chromium browser automation with unpacked MV3 plus a manual popup smoke check. Confirm exact test dependencies in Phase 1. No real job forms or live AI in automated tests.

| Suite | Evidence required |
|---|---|
| Models and REST | Table-driven coverage of 38 routes, every owner check, schema bounds, revision conflicts, concurrent singleton/primary, file bytes and envelopes |
| Resume and photos | Good PDF/DOCX, 10 MiB boundaries, malformed/archive stress inputs, cleanup paths, primary swaps, idempotent import, revision conflicts and injected provider failures |
| Provider/prompt/parse | Adapter payload normalization, timeout, abort, transient failures, schema validation, injection strings, unknown IDs/options and missing evidence |
| Detection/matching | Native controls, ARIA groups, shadow DOM, React, unknown labels, duplicate groups, prefilled values and manual exclusions |
| Fill verification | Actual accepted values, rejected/reset writes, dropdowns, skills chips, verified vs processed counts, repeatables and stale detach/replace |
| Dynamic MV3 | Delayed fields, navigation, worker restart, tab isolation, spoofed messages, Stop/Retry/Clear and deduplication |
| React | Profile sections, conditional preference fields, uploads, resume approval and demo conflict handling. Keyboard/focus, narrow widths and zoom. |
| E2E | Local app plus extension scan/direct/fallback/mock/review, dynamic field reveal, and resume upload-to-import with mocked provider |

Report command, build/fixture context, counts for passed/failed/skipped/blocked/unverified and repro details. Accuracy claims require measured fixture evidence and scope. Phase 0 checks documentation only.
