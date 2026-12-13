# Numeric public IDs

Each entity, including embedded Project, has one counter keyed by entity name. Initialization inserts a zero only if no counter exists. Atomic increment with a safe upper bound returns the newly allocated value. MongoDB's automatic _id index separates counters. Standalone collections enforce a unique publicId. Projects use the global Project counter and enforce distinct IDs inside the profile.

Allocations run outside the business transaction. Validation errors, retryable transactions and rollbacks can leave gaps. Deleting a document or the profile leaves its allocated IDs retired. Parallel writes can allocate in one order and commit in another. Unsafe public ID types and exhaustion are rejected. Counter documents are part of database state and must be backed up and restored with the collections to preserve the high-water marks.

Live tests allocated 40 IDs concurrently, verified initialization does not reset a counter, exercised the safe-integer boundary and confirmed retired IDs are not reused after rollback or deletion.
