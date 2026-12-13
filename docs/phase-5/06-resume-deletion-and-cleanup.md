# Resume deletion and cleanup

DELETE /api/resumes/{id} checks ownership inside the transaction and removes metadata. When applicable it promotes the next primary in the same transaction. Only after commit does the file service remove the formerly referenced key. A missing physical file is treated as already absent, so metadata can still be removed.

Profile deletion captures all owned resume keys and the photo key inside the same transaction that deletes related MongoDB records. After commit the existing file service removes those documents and the photo. Other files are untouched.

If physical cleanup fails, the response reports pending cleanup. The orphaned managed entry remains on disk for scoped startup reconciliation after the one-hour grace period. Stale temporary entries are also removed. Recovery checks committed references before removing managed files. A persistently unsafe path or filesystem permission error requires local operator correction before a later retry.
