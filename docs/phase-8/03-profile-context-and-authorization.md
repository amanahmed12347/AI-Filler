# Profile context and authorization

The context builder identifies a narrow category for each field using allowed labels, autocomplete and metadata. It selects only needed basic/contact, address, professional, education, experience, skill, project, certification and job-preference fields from the current profile. It passes bounded, per-field permitted facts with scoped references to the provider. Existing answers, sensitive identifiers, resume data, photos, demographic settings, revision and database IDs are excluded.

Local exact matches work with no configured provider or consent. To enable external mapping for a request, supply `{"authorization":{"consent":true,"provider":"openrouter","model":"fixture/model"}}` alongside fields. The exact provider and model must match configuration. Omission or consent false leaves analysis local. No request uses resume consent. For a nonconfigured provider, a consented unresolved batch returns 503. Health flags are configuration-only.

Later clients should disclose the provider/model and categories of profile information to be shared before requesting consent, omit or withdraw authorization on decline, and cancel an in-flight request if the user withdraws. Only send detected eligible fields and keep the original DOM snapshot locally for future stale-value checks.
