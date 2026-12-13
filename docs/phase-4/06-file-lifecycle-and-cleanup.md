# File lifecycle and cleanup

1. Validate the upload and write a unique staged file. Promote it inside the private directory before publishing metadata.
2. Update the photo metadata in a revision-checked MongoDB transaction. Capture the previous key inside that transaction.
3. After commit, query reference state and remove the previous file. If the transaction fails definitively, check reference state and clean the new candidate. An unknown commit outcome leaves the candidate for reconciliation.
4. For photo or profile deletion, clear metadata in the transaction and remove the former file after commit. The full profile cascade still removes related MongoDB records.
5. Cleanup errors leave a safe generic log and successful mutation messages identify pending cleanup. Startup reconciliation checks stale temporary entries and unreferenced managed files after a one-hour grace period, scoped to the current database. It preserves current references. Persistent ACL or unsafe-path errors need operator correction before a later startup retry.

MongoDB and the filesystem have separate commit boundaries. A failed replacement preserves the previous reference. After a successful mutation the database remains authoritative even if physical cleanup is deferred. Resume file cleanup remains Phase 5 scope.
