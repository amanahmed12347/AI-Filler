# Duplicate handling and transactions

Duplicate identity uses case-insensitive NFC-normalized keys. Education combines institution, degree, qualification, specialization and academic dates or graduation year. Employment uses company, title and dates. Skills use name. Projects use name and URLs. Certifications use name, issuer, credential ID and issue date. Matching broader name/title pairs but differing identity components flags a possible duplicate. A selected possible duplicate remains a separate record. Exact duplicates are skipped across the draft and existing records, including reviewed edits.

The profile write transaction checks the draft revision and confirms resume ownership under the profile write lock. Then it updates approved basic fields and projects and appends agreed records through existing numeric ID allocation. Failure rolls back the profile and child records together. Allocated IDs stay retired. A valid import with only duplicates is a no-op.

The in-memory receipt replays an identical payload and revision until expiry, and rejects a changed payload on a consumed draft. Once applied, the receipt replaces the stored extracted candidates. A failed transaction retains the draft for retry if the revision is still valid.
