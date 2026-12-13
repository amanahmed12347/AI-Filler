# Dropdown verification

The previous custom handler required an expanded button and visible button options with data-value and aria-selected. Closed menus could never reach the write step. Editable comboboxes could instead be handled as ordinary text. The previous option comparison missed equivalent city names and degree abbreviations. A native first prompt with no explicit value could also be mistaken for a saved selection.

## Implementation

- chrome-extension/advanced-controls.js identifies linked ARIA controls and visible options, opens one menu, scopes search to the control or its list, observes delayed options and handles closing.
- chrome-extension/autofill-content.js keeps the closed scan separate from the live option snapshot. It revalidates the control before clicking and checks the retained value or selected state. It waits for dependent native options and checks the actual selected option.
- chrome-extension/direct.mjs obtains a local search term and reanalyzes the real options before writing. The existing consent and provider flow remains in place.
- backend/src/modules/autofill/context.js, fields.js and mappings.js plus backend/src/modules/agent/assistant.js apply field-specific equivalences to direct and reviewed options.
- Tests use backend/tests/dropdowns.test.js, test-pages/dropdowns-runtime.html, chrome-extension/tests/recruitment-runtime.test.mjs, chrome-extension/tests/status-browser.test.mjs and frontend/src/extension-fixture.jsx.

## Reproduce

Run Vite on 5173 with the local MongoDB replica set running and port 8082 free. Set MONGODB_LOCAL_PORT to the local replica port. The test starts its own backend, uses a random database, and drops that database after the run.

```powershell
$env:AI_FILLER_DROPDOWNS = '1'
node --test chrome-extension/tests/recruitment-runtime.test.mjs
Remove-Item Env:AI_FILLER_DROPDOWNS
```

The unpacked Chromium toolbar run verified first name, India, asynchronously loaded Karnataka, Bengaluru from Bangalore, Mumbai after searching Bombay, Example College autocomplete, Remote in a listbox, Bachelor of Science from BSc in open Shadow DOM, and phone. The two unmatched city controls stayed blank. The second country retained Canada. Gender stayed manual. The final phone change occurred after the unmatched custom menu closed. No submit event or AI call occurred. The system suite separately checks the React-controlled native selection and rendered React state.

Local screenshots, event order and diagnostics are in .local/evidence/dropdowns. These are synthetic browser tests. There is no verified compatibility claim for external sites or individual third-party widget libraries. Unsupported controls include inaccessible widgets, multi-select listboxes and menus without a reliable owner. Late options may need Retry. A search string alone is insufficient evidence of a selection.

## Website validation regression

The same fixture now also runs six email controls before the dropdowns. The test records Chromium Runtime exceptions, pattern diagnostics from the Log domain, actual email values and field outcomes in the local validation.json file. With validation enabled, the fixture verifies ten fills including the valid email.

Chromium reproduced the reported error when the detached test control and live input read validity.valid. A literal unescaped hyphen inside the legacy email character class is invalid under v syntax. Chromium logged the error but ignored the malformed constraint. Both malformed initial patterns and the pattern introduced by the input handler were previously reported as verified.

The extension now checks syntax before either native validity read. It leaves site attributes intact. A malformed initial pattern prevents writing, while a malformed pattern introduced after input keeps the current DOM value for manual review. A well-formed pattern rejecting a saved value produces a distinct mismatch reason. The synthetic form does not establish the exact pattern used on a particular external site.
