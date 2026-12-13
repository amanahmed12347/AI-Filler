# Persistence and file cleanup

The integrated scenario restarts Express against its existing MongoDB data and private storage. It compares profile, record and résumé metadata and checks downloaded file hashes. React deletion removes fixture records and private files. Separate backend suites cover orphan cleanup, transactions and numeric ID allocation.
