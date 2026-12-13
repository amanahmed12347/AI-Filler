# Reconstruction decisions

The Phase 0 specification is the source of the schema fields and relationships. The historical Java declarations are unavailable. No fields were added to match their count.

| Decision | Basis and implementation |
|---|---|
| Embedded project | Approved representation. Replace an ordered list using the parent revision and enforce stable IDs. |
| No hard unique skill-name index | The recovered import workflow calls for possible duplicate review. Compare trimmed NFC case-insensitive names while retaining original spelling and distinct records. |
| Empty strings and null | Preserve explicitly empty optional text and nullable scalars. Require arrays to be arrays. Use missing end dates or empty optional values to mean no entered date. |
| Currency and work authorization | Use three uppercase letters with monetary amounts and store explicitly supplied work authorization as text. No historical code list or eligibility inference. |
| Internal timestamps | The profile has Mongoose createdAt and updatedAt. Only other documented metadata timestamps are present. |
| Lock and sequences | Serialize writes on profile revision. Keep sequence increments outside rollback so counters do not reuse retired IDs. |
| Private preference | Stored only inside JobPreferences, following the Phase 0 database design. The profile association provides ownership. |

Unresolved future-phase details include historical enum vocabulary, physical file staging and primary promotion integration, provider models and the resume consent preview.
