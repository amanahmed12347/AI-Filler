# Project tracking and preservation

Update [status](../../PROJECT_STATUS.md), [work index](../../WORK.md), [roadmap](../PROJECT_TRACKER.md), [decisions](../DECISIONS.md), [changelog](../CHANGELOG.md) and [test evidence](../TEST_STATUS.md) after each phase. Record blockers, files, dependencies and actual test outcomes. Use completed phase counts independently of runtime evidence.

After approval, initialize local Git with a reviewed ignore file. Ignore .env and variants except sanitized examples, credentials, Mongo data/dumps, storage/staging, resumes, photos, logs, personal fixtures, node_modules, build/dist, coverage and generated output. Store private data outside the repo. Audit staged files for secrets and personal data before every checkpoint. If sensitive data enters tracked history, stop propagation and resolve locally before remote operations.

Use a small checkpoint commit per verified phase and an optional local phase tag. Create a separate encrypted source backup after verified checkpoints and rehearse restoring to a clean local directory. If user selects private data backup, keep it separate and encrypted with independent access controls. Document database and file consistency during backup. Plan a private GitHub remote only on explicit approval. Remote creation and push are separately gated. Keep release logs and restore evidence in project tracking.
