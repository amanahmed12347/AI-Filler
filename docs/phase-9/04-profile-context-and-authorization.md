# Profile context and authorization

The singleton profile owner is resolved locally. Phase 8 classification and projection select field-specific facts and bounded candidate records. The shared field exclusions still apply when a request explicitly targets a populated field. Blocked fields do not appear in the provider projection. Current values are replaced by a presence flag. Job preferences are included only when the field mapping calls for them. Private values and file bytes are excluded.

The client must capture explicit request-specific consent and name the provider and model. A missing or mismatched grant cannot trigger an external call. Clear requests to execute forbidden actions return a local unsupported response after validation, consent and owner checks. Configuration is evaluated before calling either adapter. Health makes no external requests.
