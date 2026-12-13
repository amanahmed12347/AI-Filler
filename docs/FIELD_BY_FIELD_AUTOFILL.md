# Field-by-field autofill correction

## Findings

The worker previously analyzed all detected fields in batches and queued the resulting mappings before any write. A local analysis failure could stop the entire batch. The worker also picked fields by insertion order, so CSS-reordered controls and controls discovered later could be processed after fields visually below them. These are concrete failures of the requested execution order in the extension source. The affected external form was unspecified and was not accessed.

The content script now reports a bounded initial scan and visual top positions, with document order for ties. The worker keeps stable field IDs for the same DOM controls and reads live changes before matching and between writes. A changed option set or removed control invalidates the old mapping. The worker sends only one current field to local analysis, checks the saved profile revision and active document, awaits the content script's post-render verification, then considers the next field. A local error, unmet constraint, or reverted value is recorded for that field so later fields can continue.

Provider analysis remains optional. Popup consent can be granted for eligible fields in the run. The queue retries direct matching first for each consented unresolved field, and sends only that field to the configured provider when still unresolved. The consent is scoped to the shown field metadata. A saved-value AI suggestion goes through an independent local check, while generated and uncertain answers remain reviewable. Existing values, restricted questions, navigation isolation, Stop, Retry, Clear and manual submission remain protected.

## Changed files

- Extension workflow and scanning. chrome-extension/direct.mjs, autofill-content.js and popup.js.
- Local field classification. backend/src/modules/autofill/context.js recognizes conventional prompt prefixes for known exact field labels.
- Regression evidence. chrome-extension/tests/operation.test.mjs and status-browser.test.mjs.

## Diagnostics

Each synthetic scan exports field label and type, queue order where attempted, direct and AI status, mapping validation, write result, verification outcome, and a reason where applicable. The diagnostic JSON excludes suggested values, existing values, credentials and prompt bodies.

- [Long form and queue diagnostics](../.local/evidence/phase-14/sequential-long-form-diagnostics.json)
- [Authorized recruitment fixture diagnostics](../.local/evidence/phase-14/sequential-recruitment-diagnostics.json)
- [React fixture diagnostics](../.local/evidence/phase-14/sequential-react-diagnostics.json)
- [Advanced fixture and AI diagnostics](../.local/evidence/phase-14/sequential-advanced-diagnostics.json)
- [Write acknowledgement held in Chromium](../.local/evidence/phase-14/sequential-write-pending.png)
- [Filled synthetic form](../.local/evidence/phase-12/filled-fixture.png)

## Scope and AI configuration

The local backend's priority mode pins Gemini as primary and OpenRouter as fallback. The local environment has neither provider's model nor credential configured for live processing. Live calls stay disabled, and browser tests use mocked processing with separate consent. No credentials were reused.

The engine works within the current authorized document and supported open shadow roots. Cross-origin frames, closed shadow roots, unsupported closed custom dropdowns and controls beyond the scan budget remain manual. Replaced controls remain stale until explicitly rescanned. The existing eight MongoDB models and 38 API operations were preserved.

## Results

The 51-field fixture detected seven verified fills, one retained-value verification failure, four review results, two existing values, eight skipped controls and 29 unavailable fields. The DOM event order started with the visually first phone field even though it followed the name field in HTML. A later name field retained its value after an earlier one reverted. The in-flight test held the first write acknowledgement and checked that the next field was still empty. A worker regression also checked that the second field had not been sent to local analysis at that point.

The focused and full-system Chromium scenarios passed with synthetic MongoDB records and mocked providers. Nine extension foundation, operation, native-popup and unpacked smoke checks passed. All 108 backend tests passed, the production build passed, and both dependency audits reported zero vulnerabilities. The v1.0.0 backup still matches SHA-256 `f56e72f2182dd733cde748c10325eaf92fb33941700fef43774a63cd6a6ea6ba`.

All five frontend regressions passed, including the browser workspace, vault and résumé review scenario.
