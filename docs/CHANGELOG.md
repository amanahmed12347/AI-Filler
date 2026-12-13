# Changelog

## Phase 0

Created the Phase 0 specifications, preserved the supplied Joby Aviation reference, and established permanent project tracking. Documented the 38-route contract, reconstructed workflows, visual design direction and phase approval gates. Application implementation begins in a later approved phase.

## Phase 1

Added the loopback application foundation, operational probes, replica-set lifecycle commands, React connection screen with Joby-derived tokens, pinned dependency locks, automated tests, setup docs and source exclusions. Verified startup, proxy, database transaction, browser rendering, build and shutdown. Application models and business APIs are pending.

## Phase 2

Added eight application schemas, numeric sequences, profile ownership and scoped transactional metadata helpers, validation, indexes, private/public serialization, and synthetic tests. Verified real MongoDB transactions, concurrency, rollback, cascade and restart persistence. Business route implementation remains 0 of 38.

## Phase 3

Added 20 profile and structured-record REST operations, embedded project replacement, HTTP validation and conditional writes, live API tests, optional Atlas configuration and operation-level documentation. The Joby frontend foundation remains unchanged.

## Phase 4

Added seven preference and photo routes, transactional metadata, consent withdrawal, image validation, private file storage and profile-deletion file cleanup. Added eight integration checks and verified all regressions. Business API progress is 27 of 38.

## Phase 5

Added the five resume-vault operations, bounded PDF/DOCX validation, private attachment streaming, transactional primary selection and resume file cleanup, including profile cascade. Verified backend restart persistence, safe cleanup and full regressions. Business API progress is 32 of 38.

## Phase 6

Added internal OpenRouter and Gemini adapters, provider selection, capped structured output, normalized errors, cancellation, readiness and mocked tests. The business API inventory remains 32 of 38. No frontend changes or dependencies were added.

## Phase 7

Added local PDF/DOCX extraction, limited consent previews, restrained provider prompting, evidence-checked drafts, duplicate review and transactional profile import. Business API progress is 34 of 38.

## Phase 8

Added autofill analysis and offline config health, bounded per-field projections, request-scoped authorization, grounding and generated-answer review. Isolated resume parsing in a child process for regression stability. Business API progress is 36 of 38.

## Phase 9

Added POST /api/agent/chat and GET /api/agent/health. The assistant uses bounded history, provider-specific consent, independently validated proposals and snapshot-based current-value protection. All 38 planned backend business operations are implemented. [Phase report](phase-9/15-phase-9-report.md)

## Phase 10 — December 11, 2026

Phase 10 delivered the React workspace for profile and structured records, preferences and photo, the résumé vault and approved import, plus demo autofill and assistant review. All 38 planned APIs are integrated. [Phase 10 report](phase-10/16-phase-10-report.md)

## Phase 11 — December 11, 2026

The Manifest V3 foundation adds a loopback status popup, worker, authorized fixture communication and tab-scoped session state. It adds no npm dependencies. All 38 business operations remain implemented. Profile availability uses a Boolean projection on the existing profile GET.

## Phase 12 — December 11, 2026

Added fixture-scoped native browser autofill with detection, local exact matching, popup approval, verified writes, per-tab progress, Stop, Retry and Clear. The backend retains 38 business operations. No npm dependencies were added.

## Phase 13 — December 11, 2026

Added reviewed radio and checkbox groups, a supported ARIA dropdown, nested open shadow controls, and dynamic fixture monitoring. Optional provider-consented AI analysis and assistant proposals reuse the existing analyzer and assistant APIs. The business API inventory remains at 38.

## Phase 14 — December 11, 2026

Integrated the React workspace, API proxy, Express, MongoDB and unpacked extension in one synthetic browser scenario. Added profile revision checks to protect pending reviews and corrected Stop results for writes that never began. All 38 business operations remain implemented.

## Phase 15

Final local regression, documentation and source backup preparation. Narrowed ignore patterns so backend db and resumes source are visible to future source control. [Phase 15 report](phase-15/20-phase-15-final-completion-report.md)

The final v1.0.0 ZIP was restored and verified end to end. The local reconstruction is complete.

## Post-release extension update

Added per-document authorization, a compact popup and recruitment-fixture regression coverage. [Implementation and verification](POST_RELEASE_EXTENSION.md)

## Required-label direct fill correction — December 13, 2026

Required and optional label markers are stripped before field classification, so `Full name* (required)` and similar controls receive verified saved values. `Other website` maps to the saved portfolio URL. A Lever-style direct-fill regression asserts one-field analysis, sequential write and verification, top-to-bottom order and dynamic controls. The standard and Lever-style scenarios passed ten runs. [Implementation and verification](REQUIRED_LABEL_DIRECT_FILL_FIX.md)

## Detection and alias upgrade — December 13, 2026

Fixed the reported `44 detected · 7 eligible · 0 matched · 0 verified` state. Required markers are stripped consistently, the alias registry now covers 65 canonical properties and 374 aliases across profile, education, work, skills, certifications, projects and preferences, and section context disambiguates generic labels. Detection now supports search inputs, explicit contenteditable controls, accessible names, id/role metadata, open shadow roots and same-origin frames. Diagnostics report match strategy, candidate facts and distinct unknown, missing, ambiguous, invalid, unsupported, write and verification reasons. The active field is highlighted temporarily without stealing focus.

Final verification passed 47 backend unit tests, 66 backend integration tests, 5 frontend tests, 6 deterministic extension tests, 3 unpacked/native popup checks, the full-system Chromium scenario, and repeated standard, Lever-style and screenshot-shaped direct runs. The production build and both audits passed. No live provider, Atlas, real recruitment site or submission was used. [Coverage](MAPPING_COVERAGE.md) and [implementation report](DETECTION_AND_ALIAS_UPGRADE.md).
