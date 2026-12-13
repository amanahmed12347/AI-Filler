# Development roadmap and acceptance criteria

Each phase requires explicit approval to start. Close a phase only when every acceptance criterion is met. Each completion report records the objective, implemented behavior, files changed, installed dependencies, commands and actual results, bugs/blockers, remaining work, completed phase count and next phase scope. Update permanent tracking and prepare a verified checkpoint before pausing.

## Phase 0 — Requirements reconstruction and complete planning

- Required functionality and objective — All specifications and permanent tracking.
- Dependencies — Supplied briefs and full Joby reference.
- Expected files — docs/phase-0/, docs/design-reference/, PROJECT_STATUS.md, WORK.md, docs project records.
- Implementation sequence — Inventory → design → roadmap → verify artifacts.
- Acceptance — 20 docs, source copy, six trackers, 38 routes and approval boundary.
- Test requirements — Inventory, byte equality and link checks.
- Security and privacy — Planning only. Keep personal data and secrets out.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 1 — MERN project setup

- Required functionality and objective — Loopback scaffolds and configuration conventions.
- Dependencies — Phase 0 approval and explicit Phase 1 authorization.
- Expected files — backend/package.json, backend/src/server.js, frontend/package.json, frontend/src/App.jsx, example config, README.md, .gitignore.
- Implementation sequence — Confirm runtime and packages → scaffold → run local smoke → record commands.
- Acceptance — Backend 8082 and Vite 5173 bind to 127.0.0.1, clean install and launch.
- Test requirements — Startup/bind smoke and production frontend build.
- Security and privacy — Placeholders only. Exclude local data. Git init requires approval.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 2 — MongoDB schemas and models

- Required functionality and objective — Eight logical entities, IDs, validation and indexes.
- Dependencies — Phase 1 and local replica-set configuration.
- Expected files — backend/src/models/, backend/src/db/, tests/models/.
- Implementation sequence — Connection → schemas → indexes → sequences → transaction helper.
- Acceptance — Schema rejects invalid data, concurrency preserves singleton and numeric uniqueness.
- Test requirements — Disposable replica-set tests for constraints and index behavior.
- Security and privacy — Project private fields and keep database local.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 3 — Profile management backend

- Required functionality and objective — Create/read/update/delete profile and CRUD for structured records, embedded projects.
- Dependencies — Phase 2.
- Expected files — backend/src/modules/profile/, tests/api/profile.test.js.
- Implementation sequence — DTOs → validators → services → routes → owner/revision checks.
- Acceptance — 20 operations work, stale writes fail and project edits preserve identity.
- Test requirements — Contract and concurrency/cascade tests.
- Security and privacy — Origin limits and profile projection.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 4 — Preferences and photo management

- Required functionality and objective — Job and private preferences plus photo CRUD.
- Dependencies — Phase 3.
- Expected files — backend/src/modules/preferences/, backend/src/modules/photo/, backend/src/storage/, tests/api/preferences-photo.test.js.
- Implementation sequence — Preferences → private DTO → private file adapter → photo routes.
- Acceptance — Seven operations work, three valid priorities and safe replacement/deletion.
- Test requirements — Opt-out, MIME/size, invalid paths and interrupted file changes.
- Security and privacy — Private demography, OS-restricted storage and no-store.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 5 — Resume vault

- Required functionality and objective — Upload/list/download/delete/primary.
- Dependencies — Phase 4 storage adapter.
- Expected files — backend/src/modules/resumes/, tests/api/resume-vault.test.js.
- Implementation sequence — Format validation → store → metadata → download/delete → primary swap.
- Acceptance — Five routes work, one primary, safe 10 MiB limit.
- Test requirements — Valid and invalid fixtures, limits, concurrency and crash recovery.
- Security and privacy — Bound expansion, private paths and safe filenames.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 6 — AI provider integration

- Required functionality and objective — OpenRouter and Gemini adapters, config and JSON validation.
- Dependencies — Phase 5.
- Expected files — backend/src/ai/, tests/ai/providers.test.js.
- Implementation sequence — Verify provider contracts → config → adapters → schema validation → mocks.
- Acceptance — Each adapter produces equivalent outcomes for mocked success/failure and respects timeout.
- Test requirements — Fake fetch and redaction tests.
- Security and privacy — Server-only keys and no automatic cross-provider failover.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 7 — AI resume extraction and profile import

- Required functionality and objective — Consent, extraction, bounded AI, draft review and transactional apply.
- Dependencies — Phases 3, 5 and 6.
- Expected files — backend/src/modules/resumes/extraction.js, backend/src/modules/resumes/import.js, tests/api/resume-import.test.js.
- Implementation sequence — Preview → parse → validate → draft → apply → refresh contract.
- Acceptance — Two endpoints handle empty basics and reviewed changes safely.
- Test requirements — Synthetic PDF/DOCX, 12k limit, conflicts, stale/retry and rollback.
- Security and privacy — Minimized preview, no sensitive automatic imports.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 8 — AI autofill backend

- Required functionality and objective — Analyze and health with strict field schemas.
- Dependencies — Phases 3, 4 and 6.
- Expected files — backend/src/modules/autofill/, tests/api/autofill.test.js.
- Implementation sequence — Field validation → projections → prompt → postvalidate → envelope.
- Acceptance — Two endpoints, four mapping statuses, identity and option constraints.
- Test requirements — Mocks for malicious labels, duplicates, unsafe data and timeouts.
- Security and privacy — Exclude manual-only fields and redact webpage context.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 9 — AI assistant backend

- Required functionality and objective — Demo chat and health, approval proposals.
- Dependencies — Phases 3 and 6.
- Expected files — backend/src/modules/agent/, backend/verification/agent.integration.js.
- Implementation sequence — Demo schema → bounded context → prompt → validate proposals.
- Acceptance — Two endpoints return valid PENDING_APPROVAL proposals only.
- Test requirements — Mock invalid IDs, option constraints, history bounds.
- Security and privacy — No DOM actions or external submissions.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 10 — React frontend

- Required functionality and objective — Profile, preferences, vault/import and demo assistant/review.
- Dependencies — Phases 3–9 and approved design direction.
- Expected files — frontend/src/features/, frontend/src/components/, frontend/src/api/, frontend/src/styles/, tests/frontend/.
- Implementation sequence — Tokens → shell → forms → vault → demo/approval → responsive QA.
- Acceptance — All scoped screens support loading, errors and approval states.
- Test requirements — Component tests and keyboard/zoom review.
- Security and privacy — Safe rendering, consent and stale approval checks.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 11 — Chrome extension foundation

- Required functionality and objective — Minimal MV3 popup and message lifecycle.
- Dependencies — Phases 8 and 10.
- Expected files — chrome-extension/manifest.json, popup.html, popup.css, popup.js, background.js, content.js.
- Implementation sequence — Manifest → popup → health → injection → run lifecycle.
- Acceptance — User-triggered scan shell and loopback connectivity with tab isolation.
- Test requirements — Unpacked Chrome, denial and spoofed message checks.
- Security and privacy — No broad permissions, registered origin only.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 12 — Direct autofill engine

- Required functionality and objective — Native detection, deterministic matching, verified writes.
- Dependencies — Phase 11 and profile projection.
- Expected files — chrome-extension/formDetector.js, directMatcher.js, formFiller.js, fieldPointer.js, test-pages/native.html.
- Implementation sequence — Detect → identify → resolve → write → verify.
- Acceptance — Fill recognized eligible blanks and preserve existing answers.
- Test requirements — Synthetic native/React controls, ambiguity and verification counts.
- Security and privacy — Manual-only gating and minimal field context.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 13 — Advanced autofill and dynamic handling

- Required functionality and objective — ARIA/custom controls, repeatables, sequential fallback and lifecycle recovery.
- Dependencies — Phases 8 and 12.
- Expected files — chrome-extension/fieldMapper.js, dropdownHandler.js, choiceHandler.js, test-pages/dynamic.html, tests/extension/.
- Implementation sequence — Choice adapters → dynamic observer → AI queue → review → cancellation.
- Acceptance — Supported dynamic fixtures pass Stop/Retry/Clear and stale checks.
- Test requirements — Mutation races, worker interruption, choice verification.
- Security and privacy — Authorized row adds and bounded sequential work.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 14 — Complete integration

- Required functionality and objective — Connect backend, React, extension and fixture workflows.
- Dependencies — Phases 1–13.
- Expected files — tests/e2e/, test-pages/, project tracking docs.
- Implementation sequence — Start local stack → run workflows → resolve findings → verify contracts.
- Acceptance — End-to-end profile, vault, demo and extension workflows complete.
- Test requirements — Browser E2E plus manual accessibility and MV3 smoke.
- Security and privacy — Synthetic data and mocked AI, verify network boundaries.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Phase 15 — Final testing and preservation

- Required functionality and objective — Verified release notes, restore plan and evidence.
- Dependencies — Phase 14.
- Expected files — README.md, docs/runbook.md, docs/restore.md, trackers.
- Implementation sequence — Run suite → resolve/retest → audit tracked files → verify local restore.
- Acceptance — Evidence ledger complete and approved checkpoint ready.
- Test requirements — Full regression, fresh setup and restore rehearsal.
- Security and privacy — Exclude secrets and private data, require approval for remote push.
- Completion report — record the common evidence above and show the acceptance checks specific to this phase.

## Active status

Phases 0–15 complete (16 of 16, 100%). All 38 business operations and the isolated source restore passed local acceptance. External publication awaits separate approval. [Phase 15 report](phase-15/20-phase-15-final-completion-report.md)

## Post-release extension update

Added per-document authorization, a compact popup and recruitment-fixture regression coverage. [Implementation and verification](POST_RELEASE_EXTENSION.md)
