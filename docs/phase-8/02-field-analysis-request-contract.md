# Field-analysis request contract

POST /api/autofill/analyze accepts a JSON object with fields, optional runId and optional authorization. A field requires fieldId, label and type. Optional keys are name, placeholder, autocomplete, required, currentValue, options, section, controlType, groupQuestion and ambiguous. Options are ordered objects with label and value strings. Existing values may be null, strings, numbers, booleans or a bounded string array.

Example `{"runId":"demo-1","fields":[{"fieldId":"contact","label":"Email address","type":"email","autocomplete":"email","required":true}]}`.

Field IDs must be unique strings of at most 80 allowed identifier characters. Send one to twenty fields, up to thirty options each and up to 200 characters per label/option/context string. Current text is capped at 1,000 characters. The existing 32 KiB JSON limit and local Origin requirement apply. Unknown keys, unsupported metadata, duplicate field IDs and invalid option structures are rejected. Recognized unsupported control types return NOT_AVAILABLE rather than being sent out.
