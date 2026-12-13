# Draft review and conflict handling

Generate returns extracted candidates, warnings, revision, expiry and draftToken without writing to the saved profile. Basic candidates have EMPTY, UNCHANGED or CONFLICT state and may be eligible for explicit bulk fill. Structured candidates have NEW, DUPLICATE or POSSIBLE_DUPLICATE state. Potential duplicates remain separate options for review. Evidence is included for local review.

A draft binds to one owner, immutable resume storage key and profile revision for thirty minutes. Resume/profile deletion makes existing tokens unusable through the ownership check. Preview and draft entries expire in memory, including on process exit. Stale revisions return 412, unrelated or consumed tokens return 409, and duplicate concurrent import claims are rejected.

Phase 10 should render evidence, current and proposed values, conflict flags, per-candidate approve/edit/reject, and import confirmation. It should omit rejected rows or send rejectedIds during bulk fill. Refresh the profile after import and prompt to re-preview after expiry or stale revision.
