# Recruitment-form runtime investigation

The unpacked extension was tested in headed Chromium. Chrome opened its native toolbar popup through the extension action API. The popup authorized the active loopback document and began without a Start click. A separate MongoDB database contained a fictional profile, education, employment, skills and job preferences. Both AI health endpoints reported missing configuration. The test would fail if AI generation was invoked.

## Reproduced failures and corrections

| Field | Before | Correction and verified result |
| --- | --- | --- |
| Country | Detection classified the selected disabled placeholder as an existing value because the placeholder's HTML value was the non-empty sentinel unset. No match or write was attempted. | A disabled first option with a default selection and explicit prompt label is recognized as a placeholder. The worker matched and verified Canada. Enabled selections remain protected. |
| City | The field stayed hidden because the Country change did not occur. The initial scan had it, but the queue correctly skipped the hidden control. | The normal select change event revealed City. The existing dynamic scan added it to the queue, and the extension verified Ottawa before proceeding to the next visible field. |
| Work arrangement | The exact option was clicked and the trigger retained Remote, but verification required the old option node to remain mounted. The form removed the list when it closed, so the extension recorded a failure. | The verifier accepts a collapsed, unmounted list only after the exact matched option was clicked and the same eligible, labelled trigger retains the exact option text. A mounted option still requires its selected state. |

The correction is in chrome-extension/autofill-content.js. The worker in chrome-extension/direct.mjs includes the backend's reason when a saved match is unavailable. The fixture and runtime regression are in test-pages/recruitment-runtime.html and chrome-extension/tests/recruitment-runtime.test.mjs. No popup redesign, queue architecture replacement, Atlas migration, or provider change was made.

## Runtime evidence

After the correction, Chromium detected 14 logical fields, sent 11 single-field direct requests, and accepted ten retained writes. The trace records active-tab identification, the authorization probe, document-scoped injection, the initial detection and order, profile availability and revision, and a separate write and verification receipt for each field. The test held the first write acknowledgement and confirmed that the second field was still empty and that a second direct request had not started. It asserted actual DOM values, dynamic City queue order, and that submission never occurred.

| Field left untouched | Last stage | Reason |
| --- | --- | --- |
| Email address | Detection | An existing email was preserved. |
| Preferred work mode | Detection | The existing enabled Onsite selection was preserved, although the saved preference was Remote. |
| Portfolio URL | Local mapping | The synthetic profile had no permitted saved portfolio value. |
| Age | Eligibility | This restricted field remained manual. |

- [Before trace](../.local/evidence/recruitment-runtime/before-runtime-trace.json)
- [After trace and field outcomes](../.local/evidence/recruitment-runtime/runtime-trace.json)
- [Filled form](../.local/evidence/recruitment-runtime/filled-form.png)
- [Native toolbar results](../.local/evidence/recruitment-runtime/native-results.png)

The test used a synthetic authorized loopback form. Third-party recruitment pages and hardware toolbar clicks were outside this run. Custom dropdowns must use the existing supported accessible pattern and have their option list available when scanned. Closed or opaque widgets, cross-origin frames, and closed shadow roots remain outside this fix.

The new runtime regression, six extension foundation and operation checks, and the full React–Express–MongoDB–Chromium browser scenario passed. The original v1.0.0 archive checksum is unchanged. To rerun the isolated runtime test, serve the workspace on 5173, leave 8082 free, set MONGODB_LOCAL_PORT to the local replica-set port, and run `node --test chrome-extension/tests/recruitment-runtime.test.mjs`.
