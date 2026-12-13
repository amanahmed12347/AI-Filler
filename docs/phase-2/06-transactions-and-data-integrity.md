# Transactions and data integrity

The shared helper uses the driver transaction retry mechanism, snapshot reads and majority writes, with session cleanup in a finally block. The user profile is updated first to acquire an aggregate write lock, increment revision and record modification time. An optional expected revision rejects stale writes. Owned writes within the transaction load and validate full Mongoose documents. Callbacks must await operations sequentially and may be retried. Keep filesystem effects and external calls outside them.

Tested multi-document commits, failed validation after partial work, complete cascade rollback, concurrent delete/create and a transactional primary-resume switch. ID counters intentionally remain allocated after failure. The persistence layer provides metadata primitives. Automatic primary promotion on delete/upload and coordinated filesystem writes remain Phase 5 workflows.
