# Functional requirements

- FR-01. Create one profile, retrieve it, update it and explicitly delete it. Edit identity, contact, professional summaries, socials and related projects. Show empty states and field-specific validation.
- FR-02. List, create, edit and remove education, employment, skills and certification records. Manage projects in the profile. Keep dates and current-state flags coherent.
- FR-03. Save job preferences with at most three uniquely prioritized locations. Keep demographic consent and values in a private settings area.
- FR-04. Manage photo separately. Upload, list, download, delete and designate one primary resume. Surface failures with the prior usable state intact.
- FR-05. Explicitly parse a stored resume, disclose provider data transfer and show extracted facts. Apply eligible empty basics within the existing upload/import workflow, after validation and disclosure. Require approval for conflicts, sensitive fields and repeatables, then reload saved data.
- FR-06. User starts a scan on the current tab. Preserve user answers, fill reliable blanks, verify actual accepted values and report distinct processed and verified counts.
- FR-07. Sequentially analyze eligible unresolved fields, validate mappings, queue review and re-detect newly revealed fields within bounded work. Keep Stop, Retry and Clear scoped to the application run.
- FR-08. In the demo, accept instructions and return proposals. Approve, edit or reject individually and detect stale fields. Keep evidence and reason visible during review.
- FR-09. Keep credentials, payment, legal attestations, age and eligibility confirmations, terms, CAPTCHA, resume attachment and final submission manual. Discard ambiguous targets when identity cannot be verified.

Acceptance examples include preserving an existing typed answer, refusing an ambiguous similarly named field, displaying partial resume extraction with a warning, and rejecting a proposal after its target changes. See [test matrix](13-testing-strategy.md).
