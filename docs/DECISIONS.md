# Decision log

| Decision | Status and reason |
|---|---|
| MERN modular monolith with loopback bindings | Required by brief. Single user and no auth. |
| Eight logical entities with internal ObjectIds and public numeric identifiers | Required inventory. Atomic sequences and singleton uniqueness proposed. |
| Embedded projects via profile PUT | Proposed to preserve the route inventory and retain project identity. |
| Local single-node replica set and revision checks | Proposed for atomic multi-record mutations and stale review prevention. |
| File metadata in MongoDB and private staged local storage | Required model, with proposed recoverable staging and primary promotion. |
| OpenRouter and Gemini through server-only adapters | Required. Model and exact provider details remain configuration decisions. |
| Approval and independent grounding for AI suggestions | Required safety behavior. No autonomous final actions. |
| Joby-derived cream, ink, type and outlined actions with 8px radius | Brief and full supplied reference. Dense forms and compact popup are adaptations. |
| Git checkpoints and separately approved remote operations | Required preservation approach. No Git setup yet. |

Record the date, status, rationale and tradeoffs for phase-specific decisions as they are made. See [gaps](phase-0/15-reconstruction-gaps.md).

## Phase 1 decisions — December 10, 2026

| Decision | Status and rationale |
|---|---|
| Portable npm and MongoDB on Windows | Used project-local tools and a dedicated loopback replica set. No service installation or machine configuration changes. |
| Native Node configuration and restricted CORS | Kept a small dependency set and validated the loopback host, port and origin. |
| Operational liveness and readiness | Added /api/health and /api/ready as infrastructure probes. The business inventory remains 38. |
| Vite dev proxy | Kept browser requests relative and used backend port 8082 by default. PORT can be set consistently in both terminals. |
| Local font assets | Used Fontsource Inter and the licensed upstream Inter Display font. |
| Source protection | Verified exclusions in a separate scratch Git fixture. The project itself remains uninitialized. |

## Phase 2 decisions — December 10, 2026

| Decision | Rationale |
|---|---|
| Projects embedded with stable IDs | Ordered replacements use the existing profile scope. |
| Counter allocation outside business transactions | Failed writes can leave gaps and allocated IDs stay retired. |
| Profile revision as aggregate write lock | Coordinates child creation, project replacement and metadata cascade. |
| Duplicate skill candidates | NFC case-insensitive matching for review, with original spelling and records retained. |
| Private preference and storage metadata | Separate private projection and redaction of selected private fields on default serialization. |
| No dependency changes | Reused Mongoose and the Node test runner. |

[Phase 2 decisions and gaps](phase-2/09-reconstruction-decisions.md).

## Phase 3 decisions — December 11, 2026

- Use the configured loopback browser Origin for business writes. Require numeric If-Match revision on PUT and DELETE.
- Allocate IDs and cascade metadata through Phase 2 persistence. Supply the committed mutation revision to HTTP without a second read.
- Permit opt-in TLS Atlas for dedicated AI Filler databases. Keep localhost defaults and synthetic tests isolated from Atlas.
- Defer physical-file staging and extension projection activation to the phases that introduce those integrations.

## Phase 4 decisions — December 11, 2026

- Reuse the shared profile revision for all preference and photo writes.
- Keep private preference reads on a separate local, no-store path and clear saved values on opt-out.
- Validate image data with Multer bounds and Sharp decoding. Keep validated original bytes under opaque file identifiers.
- Stage before metadata commit and remove prior files after commit. Reconcile stale managed files under the current database namespace.
- Reuse PRIVATE_STORAGE_DIR and retain optional Atlas configuration. Local tests used port 27019 because the default port was occupied.

## Phase 5 decisions — December 11, 2026

- Reuse the private file adapter and photo cleanup lifecycle with a dedicated resume namespace.
- Use bounded structural PDF and DOCX validation before staging. Pin yauzl and saxes for safe ZIP traversal and XML structure checks.
- Allocate independent IDs for duplicate filenames. Select the first upload automatically, and promote the newest remaining resume when deleting the primary.
- Keep metadata writes and primary switches inside the existing profile transaction. Remove physical files after commit and reconcile aged orphan entries at startup.

## Phase 6 decisions — December 11, 2026

- Keep explicit server-only provider, model and key configuration. Leave providers inactive at startup and omit default model selection.
- Use native fetch, streamed byte limits and shared abortable deadlines. Disable redirects and automatic provider failover.
- Permit one opt-in OpenRouter compatibility retry for explicit unsupported JSON-object mode within the same deadline.
- Parse JSON objects independently from domain validation. Keep errors and readiness credential-safe.

## Phase 7 decisions — December 11, 2026

- Use preview and generate modes on the existing parse endpoint. Make consent single-use and bound to the exact approved text, owner, revision, resume and configured provider/model.
- Keep previews, drafts and idempotent receipts bounded and short-lived in memory.
- Require literal evidence for meaningful extracted values and explicit replacement approval for populated basic fields.
- Append approved structured records, skip exact normalized duplicates and expose possible duplicates for review.

## Phase 8 decisions — December 11, 2026

- Allow cautious local matches without external consent. Scope any external authorization to the configured provider and model per request.
- Verify provider claims against field-specific saved facts and exact unique options. Set a conservative provider confidence minimum of 0.85.
- Compose review-only professional suggestions from one selected verified fact instead of accepting arbitrary generated factual claims.
- Use cached-free offline health readiness. Keep application-form writes and verification in the future extension.
- Isolate the existing native-document parser in a bounded child process after intermittent parent test process exits.

## Phase 9 — Assistant contract and review

Use the Phase 0 bounds for messages, demo fields and chat history. The request's formContext supplies authoritative old values. The five intent names and JSON fields reconstruct the historical capabilities. Require explicit per-request provider/model consent. Treat user context as data, project only eligible facts, and verify all provider proposals independently. Populated fields require a correction explicitly targeting the field. Every proposal requires user review in the future UI. Health checks local configuration only. [Request contract](phase-9/02-assistant-request-contract.md) · [Response contract](phase-9/06-structured-proposal-response.md)

## Phase 10 — December 11, 2026

Use hash navigation and existing dependencies. Apply the supplied Joby tokens and native controls. Keep AI consent and proposal decisions in memory. Use a separate local fixture database and mocked transport for browser verification. [Phase 10 report](phase-10/16-phase-10-report.md)

## Phase 11 — December 11, 2026

Use popup-only messages, narrowly allowlisted local fixtures, explicit injection, session storage and a Boolean profile projection. Keep backend hosts and origins protected.

## Phase 12 — December 11, 2026

Reuse the existing local analyzer with an exact development extension Origin and a status-only availability query. Keep proposal values and field pointers in memory. Treat populated controls as preserved and keep multi-choice, custom, and restricted controls manual.

## Phase 13 — December 11, 2026

Use explicit fixture paths and document-scoped review tokens. Process direct exact matches first. Require separate consent for AI fallback and assistant requests. Retain only operation outcomes in extension session storage.

## Phase 14 — December 11, 2026

Use an opaque ETag on the existing profile-availability projection as the review freshness check. Recheck the token before applying values or using the profile in an AI request. Keep the first write acknowledgement controllable only inside browser tests.

## Phase 15 — December 12, 2026

Keep the v1.0.0 source archive, manifest and restore receipt outside the working tree. Keep personal application data separate. No external publication was authorized. [Phase 15 report](phase-15/20-phase-15-final-completion-report.md)

Acceptance is limited to the local fixture scope. Store the checksum and findings alongside the immutable ZIP. Keep a verified independent copy when separately authorized.

## Post-release extension update

Added per-document authorization, a compact popup and recruitment-fixture regression coverage. [Implementation and verification](POST_RELEASE_EXTENSION.md)
