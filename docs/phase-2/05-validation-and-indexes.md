# Validation and indexes

Mongoose uses strict paths and non-coercing primitive casts. Explicit scalar null remains available for optional fields, and optional empty text differs from null and absence. Required text rejects blanks. Lists default empty and reject null arrays, null entries, non-arrays and oversize lists. Unknown and managed write keys are rejected. Date validation checks real calendar days, compares at common precision and rejects an end date for a current record. URL validation permits HTTP(S) without credentials. Salary amounts require a three-letter uppercase currency code and max ≥ min. Location names and ranks must be distinct with at most three rows. Name comparisons normalize only for matching and leave stored spelling intact.

| Index | Scope |
|---|---|
| unique publicId | Seven standalone collections |
| unique singletonKey | UserProfile |
| profileId ascending, publicId ascending | Education, WorkExperience, Skill, Certification |
| unique profileId | JobPreferences |
| profileId ascending, uploadedAt descending, publicId descending | Resume |
| unique profileId and isPrimary, filtered to isPrimary true | Resume |

Indexes build before persistence is returned. The future API layer should map duplicate-key error code 11000 to a safe conflict response without echoing raw index diagnostics. Skill duplicates remain separate records. The normalized candidate lookup supports review without adding a uniqueness rule absent from the reconstructed brief.
