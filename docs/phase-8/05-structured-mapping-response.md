# Structured mapping response

Analysis returns the standard success envelope with data.mappings and data.provider. Provider is null for a local-only response. Mappings appear in request order, one per field. Each contains fieldId, fieldLabel, suggestedValue, source, confidence, status, note and optional optionLabel. The backend takes fieldLabel from the request and generates its own note.

Example `{"fieldId":"work-mode","fieldLabel":"Preferred work mode","suggestedValue":"W_REMOTE","source":"PROFILE","confidence":1,"status":"MATCHED","note":"Verified against a permitted saved value.","optionLabel":"Remote"}`.

| Status | Meaning |
|---|---|
| MATCHED | Value and compatible control independently validated against a scoped saved fact |
| GENERATED | Review-only wording composed from a selected and verified saved fact |
| NOT_AVAILABLE | Unsupported, no information, missing provider result or no authorization for unresolved work |
| NEEDS_REVIEW | Restricted, ambiguous, existing value, uncertain source, option or confidence |

Provider objects use the same concept fields and internal sourceRefs. Source values are PROFILE, GENERATED or NONE. Unknown/duplicate IDs, invalid confidence, unexpected keys, nested values or unsupported statuses fail with 502. Missing rows are reported as unavailable. Review and unavailable rows carry null, NONE and a trusted reason.
