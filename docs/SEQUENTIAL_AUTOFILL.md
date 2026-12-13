# Sequential autofill and AI setup

## What changed

The former popup refreshed readiness on opening. It only dispatched autofill after a separate Start click, and website authorization returned without starting the operation. Its worker already awaited individual writes, but queued mappings were written before dynamic discovery. An earlier write could change a later select's options, leaving its mapping stale for the rest of the run. These failure paths were reproduced with synthetic fixtures. The exact third-party form from the original report was not supplied.

Opening the popup now starts an idle authorized document. Authorizing a new document starts its queue immediately. Reopening the popup reads the existing operation or its saved result. The worker scopes website grants to the original Chrome document and keeps them in session storage across worker suspension. Navigation clears the grant for the old document. Stop, Retry and Clear retain their separate roles.

The worker can still analyze safe metadata in batches. It dispatches one browser write at a time, waits for post-render verification, reports the result and checks for changed options and newly visible fields before processing the next write. It rechecks the profile revision and active document before each write. The content script rejects concurrent writes and repeated field attempts. Replaced controls and restricted fields are kept out of the write path. The popup displays the current label, position, processed and remaining counts, and separate review and result states.

Native radios and checkboxes use normal click events so site handlers can respond. Native inputs and accessible open shadow roots continue to work. The custom dropdown path only handles already open, explicitly linked, single-select ARIA lists with non-submit button options and observable selection state. Closed, opaque or unsupported widgets, embedded frames and fields beyond the bounded scan remain manual. Late asynchronous rerenders outside the bounded observation window can require another run.

## Configure one AI provider

The checked backend environment reports `PROVIDER_MISSING`. No provider is selected. The health routes report local configuration and do not validate live credentials. Use a fresh key, store it only in `backend/.env` and select one provider and an explicit model available to that account.

| Provider | Variables in backend/.env |
| --- | --- |
| OpenRouter | `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` using an explicit `vendor/model` ID |
| Gemini | `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL` using an explicit `gemini-…` ID |

Set the key and model variables for the selected provider. Restart Express from the backend directory using `node --env-file-if-exists=.env src/server.js`, preserving your MongoDB environment. Refresh AI Filler. The readiness endpoints are `GET /api/autofill/health` and `GET /api/agent/health`. No live provider call is required to check configuration. Optional external analysis remains consented and sends scoped facts. An AI mapping only enters the write queue after independent local revalidation of the saved value and its mapping. Generated or ambiguous suggestions require review.

## Files

Extension changes are in `direct.mjs`, `protocol.mjs`, `autofill-content.js`, `advanced-controls.js`, and the popup HTML, CSS and JavaScript. Updated regression coverage is in `tests/operation.test.mjs`, `tests/status-browser.test.mjs` and `tests/native-popup.test.mjs` under `chrome-extension`. No backend model, business route, credential, or extension permission was added.

## Verification

- Native Chrome for Testing opened the actual toolbar popup. An already authorized local fixture started and completed without a Start click. The popup measured 480 CSS pixels and loaded Inter without a decode or console error.
- The full browser regression and focused MongoDB-backed form scenario tested automatic application, an updated select option, dynamic and shadow controls, manual value preservation, restricted fields, real DOM verification, Stop while a write was held, Retry, Clear and mocked AI review. The browser test confirmed the next field stayed empty while the current write acknowledgement was held.
- The backend suite passed 98 tests. All five frontend tests passed. The extension foundation, operation, unpacked, native-popup and browser regressions passed. The production build passed and both dependency audits reported zero vulnerabilities.
- The eight MongoDB models and 38 business operations were retained. The original v1.0.0 source backup matched SHA-256 `f56e72f2182dd733cde748c10325eaf92fb33941700fef43774a63cd6a6ea6ba`. No live AI request, deployment or third-party form submission was made.

[Native activation](../.local/evidence/popup-fix/native-toolbar-auto-start.png) · [Sequential write in progress](../.local/evidence/phase-14/sequential-write-pending.png) · [Verified form values](../.local/evidence/phase-12/filled-fixture.png)
