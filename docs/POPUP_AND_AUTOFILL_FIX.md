# Popup width, font and autofill repair

## Findings and changes

- The former `InterDisplay-Medium.woff2` had a WOFF2 signature and declared 113,476 bytes in its header. The installed file contained 14,369 bytes. The extension now ships the verified 48,256-byte Inter Latin variable WOFF2 from the project's pinned Fontsource package, with its SIL Open Font License. The CSS exposes the face as Inter at weights 100–900 with Segoe UI, Arial and sans-serif fallbacks. The React app had a second copy of the same truncated asset. Its heading token now uses the existing Inter Variable font.
- The old popup assigned 420 px to the body, constrained it to the incoming viewport with `max-width: 100vw`, and supplied no fixed width on the root. Chrome could size the toolbar document below the body's requested width. Both root and body now have a 480 CSS px width and minimum. Ordinary labels use normal wrapping, long content can wrap in its own area, and result lists scroll vertically.
- The toolbar layout retains the existing palette and connection data. It places field counters above the main action, keeps operation buttons in a single row, and puts assistant controls behind a disclosure alongside the existing Intelligent Autofill, Results and Review sections.
- The old 30-option cutoff could exclude a typical country, region or employer dropdown before matching. Native single-select controls now carry up to 300 options within the existing request budget. The full list still participates in uniqueness checks and the live option must match during post-fill verification. Other controls retain their limits and protections. A no-fill result now distinguishes absent eligible fields from absent verified matches.

## Files

- Extension popup and content flow. `chrome-extension/popup.css`, `popup.html`, `popup.js`, `autofill-content.js` and `direct.mjs`.
- Font. `chrome-extension/assets/Inter-Latin.woff2` and `OFL-Inter.txt` replace the former Inter Display pair. `frontend/src/styles/tokens.css` now uses the existing variable Inter, and the duplicate truncated file and its accompanying license copy were removed from `frontend/src/fonts`.
- Backend. `backend/src/modules/autofill/fields.js` widens validation for native single-choice lists on the existing analyzer.
- Regression. `chrome-extension/tests/native-popup.test.mjs`, `status-browser.test.mjs` and `unpacked.test.mjs`. The frontend workspace regression accepts a test port override because 5174 was already occupied.

## Verification and scope

The unpacked extension was loaded in headed Chrome for Testing. The native Chrome action opened its toolbar popup, identified by the browser as a POPUP context. The native viewport, body width and scroll width each measured 480 CSS px. Inter loaded, the service worker returned database readiness, and Chrome reported no font decode, OTS or unexpected error entries during the check.

- [Native toolbar screenshot](../.local/evidence/popup-fix/native-toolbar-480.png)
- [Verified results on a synthetic recruitment form](../.local/evidence/post-release/compact-results.png)
- [Filled synthetic form](../.local/evidence/phase-12/filled-fixture.png)

The full browser workflow passed with a native select containing 160 additional options. It asserted that the saved value was selected in the DOM and exercised authorization, direct fill, existing and restricted values, large choices, React controls, dynamic fields, stale protection, Stop, Retry, Clear and consented mocked AI. The originally reported form was unspecified. Third-party forms, embedded frames, unsupported custom controls and live providers were outside this verification.

The 98 backend checks, all five frontend tests and the extension foundation, operation, unpacked, native-popup and full browser suites passed. The frontend production build passed, and both npm audits reported zero vulnerabilities.

No model, business API operation or extension permission was added or removed. The eight models and 38 operations remain present. The original v1.0.0 archive matched the recorded SHA-256 `f56e72f2182dd733cde748c10325eaf92fb33941700fef43774a63cd6a6ea6ba`.
