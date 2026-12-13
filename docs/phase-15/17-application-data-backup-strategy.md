# Application data backup strategy

Keep code archives separate from application data. For a future authorized data backup, stop application writes, export the dedicated database with the numeric sequence collection and copy the matching private storage directory at the same checkpoint. Encrypt the backup, restrict access, maintain an independent copy and rehearse restoration using synthetic data. Restore database and files together before startup reconciliation. The source release contains no exported records.
