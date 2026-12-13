# Detection, alias and direct-fill upgrade

December 13, 2026

## Reported symptom

A live recruitment page showed `44 detected · 7 eligible · 0 matched · 44 processed · 0 verified · 37 skipped · 7 unavailable`. Full name, email, phone, current location and current company stayed empty.

## Findings

The sequential queue was already correct: it scans, analyses one field, writes, awaits verification and only then advances. The failure was classification and reporting.

1. Required markers survived label cleanup in some labels, for example `Full name* (required)`. The canonical lookup then received `full name*` rather than `full name`.
2. Labels with several markers or marker words in different orders were not fully normalised.
3. Alias coverage was narrow. Common variants such as `Applicant name`, `Given name`, `Surname`, `E-mail`, `Contact number`, `Current city`, `Present company`, `College name`, `Degree name`, `Key skills`, `LinkedIn Link`, `GitHub Link`, `Portfolio website` and `Other website` were missing or only weakly matched.
4. Only the label, placeholder, autocomplete and name were used for identity. `id`, `role`, section context and a robust accessible-name fallback were missing.
5. A weak category match looked like a failed exact match. Rows showed a generic note instead of distinguishing an unknown field, a missing saved value, an unsupported control or an ambiguity.
6. Required/optional marker cleanup also needed to happen in the backend so other callers receive the same result.
7. A stale direct-match note remained attached to a row after AI review filled or rejected it, producing text such as `Rejected · No exact saved-field mapping…`.

## Changes

### Detection

`chrome-extension/autofill-content.js`

- Accepts `search` inputs and explicit `contenteditable` controls in addition to text, email, tel, url, number, date, month, textarea and native select.
- Reads labels from `aria-labelledby`, `aria-label`, native `labels`, a wrapping label, nearby question containers, placeholder, and finally name/id. The accessible-name fallback removes nested controls and contenteditable content from cloned labels.
- Strips asterisks, bracket markers, required/optional words and surrounding punctuation anywhere in the label.
- Traverses supported open shadow roots and same-origin frames with a bounded element budget. Cross-origin and inaccessible frames stay untouched.
- Ignores nested inherited contenteditable regions so one editor is not reported several times.
- Adds `id` and `role` to the metadata sent to the backend.
- Checks visibility, a non-zero box, disabled/read-only/aria-busy state and restricted labels before eligibility.
- Rejects duplicate label bindings and duplicate ids.
- Computes an absolute document top across frames so a field inside an iframe keeps its real top-to-bottom position.
- Highlights the active field with a temporary outline and `data-ai-filler-active`, scrolls only when the field is outside the viewport, and restores the original inline styles afterwards. Focus is not stolen.
- Uses the element's own document and window for input validation and the native value setter, so writes work in same-origin frames.

### Matching and context

`backend/src/modules/autofill/context.js`

- Central registry now has 65 canonical keys and 374 alias strings covering name parts, contact details, address, headline, current role, employer, experience, summaries, all social and portfolio URLs, education metadata, work metadata, skills, projects, certifications and job preferences.
- Aliases and page labels share one normaliser: NFC, lower case, punctuation and bracket removal, camelCase/snake/kebab splitting, marker and instruction removal, whitespace collapse.
- Exact lookup order: label/accessible name, autocomplete, name/id, placeholder.
- A conflicting autocomplete token and label become `NEEDS_REVIEW` instead of guessing.
- Section context disambiguates generic labels: `Name` under Projects, Certifications, Skills or Education; `Location` under Work experience or Education; `Job location` under application preferences.
- Current employer and current role facts come only from work rows with `isCurrent: true`.
- Weak matches remain non-exact and are never written directly.
- Multi-value list fields are flattened into individual facts. Several facts for one control become `NEEDS_REVIEW`.
- Diagnostics now include the match strategy and the candidate canonical key.

### Results and reasons

`backend/src/modules/autofill/fields.js`, `mappings.js`, `routes.js`

- Accepts `id` and `role` metadata.
- Missing-value notes name the actual category, for example `No saved middle name value is available for this field` or `No current employer is saved in the profile`.
- Unknown, missing, ambiguous, invalid option, unsupported and existing-value cases return distinct safe notes.
- Local mappings expose `strategy` and `candidate`. AI-only fields return a note explaining that no exact local mapping exists and that AI review can be authorised.
- Exact local matches remain the only values written without AI. Generated text and AI matches still require review.

### Queue and popup

`chrome-extension/direct.mjs`, `chrome-extension/popup.js`

- Sends `MARK_DIRECT` before matching and before writing, and clears the marker when the run ends.
- Clears stale direct notes when a row is verified or rejected.
- Displays the candidate saved field for unavailable rows and keeps the row outcome visible.
- One-field analysis, single-write, verification-before-advance and the existing Stop/Retry/Clear behavior are unchanged.

## Fixtures and regression coverage

- `test-pages/recruitment-runtime.html` now has 17 rows and 13 verified writes. It adds a contenteditable summary, an open shadow-root university field and a same-origin iframe degree field.
- `test-pages/lever-mapping-runtime.html` has 44 rows and 10 verified writes, including a job title revealed by filling the current company.
- `test-pages/lever-screenshot-runtime.html` is a screenshot-shaped Lever form with 44 rows and 7 verified writes. Its links are prefilled and preserved, hidden metadata is skipped, and the current job title is revealed after the current company write.
- Backend integration adds semantic alias coverage, extended work/education/skill metadata coverage, section-context cases and distinct unavailable reasons.

## Final verification

| Suite | Result |
| --- | --- |
| Direct runtime, standard fixture | 6 final passes |
| Direct runtime, Lever-style fixture | 6 final passes |
| Direct runtime, screenshot-shaped Lever fixture | 1 final pass |
| Backend unit suite | 47 of 47 passed |
| Backend integration suites | 66 of 66 passed across eight suites |
| Backend autofill integration | 14 of 14 passed |
| Frontend workspace suite | 5 of 5 passed |
| React production build | Passed |
| Extension foundation and operation | 6 of 6 passed |
| Full-system Chromium scenario | 1 of 1 passed |
| Unpacked extension and native popup | 3 of 3 passed |
| Backend dependency audit | 0 vulnerabilities |
| Frontend dependency audit | 0 vulnerabilities |

The repeated runtime runs asserted one-field analysis, interleaved write and verification, top-to-bottom order for controls visible at scan time, retained values, existing-value protection, temporary highlighting and no form submission.

Commands used:

```powershell
$env:MONGODB_LOCAL_PORT = '27019'
node .local\npm\package\bin\npm-cli.js --prefix backend test
node --test backend/verification/autofill.integration.js
node .local\npm\package\bin\npm-cli.js --prefix frontend test
node .local\npm\package\bin\npm-cli.js --prefix frontend run build
node --test chrome-extension/tests/foundation.test.mjs chrome-extension/tests/operation.test.mjs
node --test chrome-extension/tests/unpacked.test.mjs chrome-extension/tests/native-popup.test.mjs
node --test chrome-extension/tests/status-browser.test.mjs
node --test chrome-extension/tests/recruitment-runtime.test.mjs
$env:AI_FILLER_LEVER_FIXTURE = '1'
node --test chrome-extension/tests/recruitment-runtime.test.mjs
$env:AI_FILLER_LEVER_FIXTURE = 'screenshot'
node --test chrome-extension/tests/recruitment-runtime.test.mjs
```

`status-browser.test.mjs` needs port 8082 free because it starts its own isolated Express instance. The unpacked and native popup checks need the local backend running.

## Evidence

- `.local/evidence/recruitment-runtime/runtime-trace.json`
- `.local/evidence/recruitment-runtime/filled-form.png`
- `.local/evidence/recruitment-runtime/native-results.png`
- `.local/evidence/lever-mapping-runtime/runtime-trace.json`
- `.local/evidence/lever-screenshot-runtime/runtime-trace.json`
- `.local/final-*.log` and `.local/repeat-final-*.log`

The observed screenshot-shaped diagnostics include 44 scan rows, 7 verified direct writes, 3 preserved prefilled links, 1 unavailable unmapped identifier, 2 restricted/manual controls, 1 reviewed duplicate binding and 24 skipped hidden metadata inputs.

## Limitations

No live provider credential, Atlas cluster, real recruitment submission or third-party form was used. Only synthetic fixtures were filled. Compatibility is not claimed for every recruitment site; closed shadow roots, cross-origin frames, canvas widgets, multi-select tag entry and components that ignore native input/change events remain outside the automated surface. See [mapping coverage](MAPPING_COVERAGE.md).
