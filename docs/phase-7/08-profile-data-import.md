# Approved profile import

POST /api/resumes/{resumeId}/apply-extracted-data requires local Origin, JSON and a quoted If-Match revision. Use explicit approve true. A fictional request is `{"draftToken":"<draft token>","approve":true,"autoFillEmptyBasics":false,"approvals":[{"id":"basic.email","value":"reviewed@example.test","replace":true},{"id":"education.1"}]}`.

The client may provide reviewed values for existing candidate IDs. Candidate scope still applies. Changing an existing populated basic field requires replace true. Missing or empty basic proposals cannot clear existing data. Bulk fill is separate opt-in and limited to eligible empty name/contact/location/headline candidates, with optional rejectedIds. Existing zero and false values are not treated as empty. A reviewed address or link-list replacement is explicit.

The response contains resumeId, revision, per-section imported counts, and duplicatesSkipped. Structured rows append, preserving existing records and embedded project order and IDs. Apply makes no provider request.
