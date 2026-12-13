# Option validation and review rules

Select, radio, checkbox-group and supported combobox/listbox snapshots use the supplied option identities. The backend matches a saved value to a unique option label or value using normalized equality, requires the exact observed option label for AI suggestions and returns the actual option value. Placeholder options with blank value are skipped. Ambiguous or unsupported choices do not return a preferred value.

Existing field values, including explicit false and zero, are preserved. Restricted fields always require manual handling. Unsupported controls are unavailable. Reviewed professional suggestions use constrained server wording from one verified fact and cannot contain arbitrary model-authored factual claims.

The browser must re-check field identity, current value, option availability and user consent before applying any mapping. GENERATED and NEEDS_REVIEW cannot authorize a write.
