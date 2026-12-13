# Required-label direct fill correction

> A later upgrade expanded the Lever-style fixture to ten verified writes and added broader alias, context, shadow-root, iframe and contenteditable coverage. See [detection and alias upgrade](DETECTION_AND_ALIAS_UPGRADE.md) and [mapping coverage](MAPPING_COVERAGE.md). The verification table below records this correction's original run.

## Findings

The direct engine already analyzed one visible field at a time and awaited each write before moving to the next field. The observed failure was in how label text was read, not in the write loop.

Forms commonly mark required controls inside the label or accessible name, for example `Full name* (required)`, `Email* (required)` and `Phone *`. The content script removed only a trailing `(required)` marker, leaving the asterisk attached to the label. The backend alias table then compared `full name*` and `email*` instead of `full name` and `email`. `Full name*` had no weak fallback and was reported as unavailable. `Email*` and `Phone*` matched a category but lost exact-match status, so no verified saved value was written. On a Lever-style form this skipped the first three visible controls while later controls were filled, which looked like an order failure or a form-wide direct-fill failure.

The synthetic Lever-style fixture also exposed an unmapped `Other website` URL field. The saved portfolio URL is the existing profile fact for that control.

## Changes

- **Label normalization.** `chrome-extension/autofill-content.js` removes repeated trailing required or optional markers in any order: asterisks, `(required)`, `(optional)`, `[required]`, `[optional]`, and plain `required` or `optional` words.
- **Defensive backend normalization.** `backend/src/modules/autofill/context.js` applies the same cleanup before exact-alias and weak-label classification so other callers receive consistent results.
- **Portfolio alias.** `Other website` and `Other website url` now resolve to the saved `portfolioUrl` fact. Generic URL fields without a matching saved fact remain unavailable.
- **Sequential regression.** `chrome-extension/tests/recruitment-runtime.test.mjs` now runs a Lever-style fixture through the native toolbar. It asserts one-field local analysis, interleaved write and verification events, top-to-bottom order for controls visible at scan time, and ten verified values. Dynamically revealed controls are still appended when they become visible.

The queue remains single-write: it scans, matches one current field, checks the profile revision and active document, writes, awaits post-render verification, checks for changed options or newly revealed fields, then processes the next field. No batch write path was added.

## Fixture and command

The Lever-style synthetic page is `test-pages/lever-mapping-runtime.html`. It includes required markers, current and past employers, a conditional location control, a prefilled value, disabled and read-only controls, a restricted age field, a file upload, duplicate labels and hidden tracking inputs.

```powershell
$env:MONGODB_LOCAL_PORT = '27019'
$env:AI_FILLER_LEVER_FIXTURE = '1'
node --test chrome-extension/tests/recruitment-runtime.test.mjs
```

Without `AI_FILLER_LEVER_FIXTURE`, the existing recruitment fixture runs unchanged.

## Verification

The direct scenario passed ten runs in total, alternating the standard and Lever-style fixtures. Each run reported one test, one pass and zero failures. The first eight runs were consecutive; the final two followed a port-conflict setup attempt where port 8082 was still occupied by a separately started Express instance, then passed after that instance was stopped.

| Suite | Result |
| --- | --- |
| Direct runtime, standard and Lever-style, ten runs | 10 of 10 passed |
| Backend autofill integration | 10 of 10 passed |
| Backend unit suite | 47 of 47 passed |
| Frontend workspace suite | 5 of 5 passed |
| React production build | Passed |
| Extension foundation and operation | 6 of 6 passed |
| Full system Chromium scenario | 1 of 1 passed |
| Unpacked extension and native popup | 3 of 3 passed |

No live provider, Atlas database, third-party website or submission action was used. Embedded frames, closed shadow roots unsupported widgets remain outside the automated surface.
