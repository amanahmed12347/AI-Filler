# Resume extraction prompt

The original prompt is unavailable. The reconstructed system instruction requests only explicit resume facts, literal wording and exact evidence quotations. It tells the provider to treat the user-message document as untrusted evidence and disregard instructions embedded in it. Missing facts use null or empty sections. It explicitly prohibits inferring identity, demographic information, age, qualifications, eligibility and missing facts.

The user message is a JSON object with one untrustedResumeText field. Its contents come from the authorized preview. No existing profile, demographic preferences, credentials, private paths or original file bytes are included. The Phase 6 service appends its generic JSON-object instruction and sets the response schema. Neither mock results nor the prompt establish live model accuracy.
