# MongoDB setup

Use the Community 8.0.26 Windows x64 ZIP from the [MongoDB download archive](https://www.mongodb.com/try/download/community-edition/releases/archive). The downloaded payload originated at [MongoDB's file server](https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.26.zip). Place the executable from the archive at `.local/mongodb/bin/mongod.exe`; keep the archive license and notices with it. The transfer was interrupted after the complete executable entry. That entry was extracted from the archive prefix and reported MongoDB 8.0.26. Windows reported it as unsigned.

The [README](../../README.md) has the tested PowerShell startup and shutdown commands. The verified set is aiFiller on 127.0.0.1:27018 with data under .local/mongo-data. The init script waits for a writable primary and handles an existing initialized set. Stop targets this local set and sends MongoDB's shutdown command. The log recorded a completed shutdown with exit code 0.

The default development database is ai_filler_dev. The transaction suite creates a unique ai_filler_test database, commits one synthetic record and drops the isolated database in cleanup. Verification also exercised a failed Mongoose connection and an actual shutdown yielding readiness 503. Application schemas are Phase 2 scope.
