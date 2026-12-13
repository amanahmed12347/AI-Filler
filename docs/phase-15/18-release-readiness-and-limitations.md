# Release readiness and limitations

The acceptance scope is a local release candidate using synthetic fixtures and mocked AI. Live OpenRouter, live Gemini, Atlas, real recruitment-site compatibility, toolbar affordance and full screen-reader checks remain unverified. Cloud backup, repository initialization, extension publication and deployment are separate approval decisions.

| Area | Acceptance scope |
| --- | --- |
| Source, database and backend | Local, loopback-only release. Eight logical models and 38 business operations. |
| React and extension | Verified workspace and unpacked Chromium fixture workflows. |
| Direct and advanced autofill | Local fixtures, supported native controls and documented advanced patterns. |
| Mocked AI | Mock consent, parser, mapping and assistant integration coverage. |
| Live AI and Atlas | Separate future verification with rotated credentials and synthetic inputs. |
| Toolbar and accessibility | Automated browser focus, keyboard, zoom and layout checks. Native toolbar and full assistive-technology testing remain manual. |
| Third-party compatibility | Outside the verified fixture scope. |
| Source integrity and restore | Archive and extracted-file digests, clean lockfile installs and restored runtime results in the release receipt. |
| Public deployment and extension publication | Separate decisions. The local unauthenticated architecture is scoped to loopback. |
