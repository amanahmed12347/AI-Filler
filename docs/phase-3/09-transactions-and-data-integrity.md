# Transactions and data integrity

Startup registers the existing persistence models and waits for indexes and ID counters. Profile create is guarded by the singleton unique index. Each child mutation locks and increments the owning profile revision in the transaction. Mutation responses use the revision returned by that transaction. A failed operation rolls back records and revisions while counter allocations remain retired.

Profile deletion removes child collections, preferences and resume metadata in one transaction. Embedded projects and photo metadata are removed with the profile. The response explicitly reports database deletion. Physical photo and resume file handling must join this workflow when storage services are introduced in Phases 4 and 5.
