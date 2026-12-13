# Security and privacy

| Risk | Control and verification |
|---|---|
| Loopback drive-by requests or rebinding | Bind React/Express locally, validate Host and exact Origin, use narrow CORS, reject disallowed browser contexts before side effects. Require consistent JSON and approved multipart origins. Explicit extension ID allowlist. Test form-post and preflight rejection. |
| Disclosure to webpages | MV3 isolated content scripts, validate sender/document, avoid webpage bridges, pass minimal fields and apply only user-triggered eligible values. No sensitive projection. |
| Prompt injection or fabricated answers | Delimit untrusted data; allowlist targets, evidence and options independently of model output. Human review for generated or uncertain values. |
| Provider disclosure | Explicit consent and preview for resume processing, minimize contextual fields, suppress private preferences, DOB, credentials and PII not required by purpose. Avoid prompt logging. |
| Unsafe local storage | Private root, narrowly scoped OS permissions, bounded upload/expanded archive, path containment, random keys and safe download headers. Accept proposed JPEG/PNG photos only, cap at proposed 5 MiB and check signatures/dimensions. No arbitrary SVG or public file URLs. |
| UI injection | Render untrusted text as text in React and extension, avoid innerHTML, validate URLs and use safe link behavior. |
| Race and recovery | Revision/transaction checks, document-scoped run tokens and verified writes. Stage file mutations and reconcile private storage after failure. |
| Data retention | Keep operation/draft data in memory or trusted session storage. Use sanitized logging with no PII, keys, transcripts, raw uploads or page content. Back up sensitive local data only by explicit user choice. |

No auth is planned. Loopback reduces network exposure and assumes a trusted OS account and local environment. Any move to remote hosting requires a new security design. Final action, sensitive answers and manual checks remain under user control.
