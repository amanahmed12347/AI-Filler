# Security and privacy

Chat requires the configured local Origin and a JSON body. The application-level size bound and field limits apply before provider processing. Projection reuses Phase 8 eligibility and restricted-field checks. Untrusted text stays in a separate data payload and receives credential-pattern sanitization. The provider receives only the selected facts for permitted (and where appropriate explicitly targeted) fields. General natural-language text can still contain personal information; the frontend should present the text and selected processing destination at consent.

Restricted categories include private preferences, financial and government identifiers, credentials, legal attestations, file attachments and unsupported controls. The assistant has no mechanism to mutate records, submit forms or use browser tools. Transport failures return sanitized errors and requests abort on disconnect.
