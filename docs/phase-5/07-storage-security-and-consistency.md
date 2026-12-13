# Storage security and consistency

Upload files are validated before staging. The shared storage service writes and flushes an exclusive temporary file before promoting it inside the private directory. Metadata is then committed with the numeric ID, ownership and file size. Definitive database failure triggers reference-checked cleanup. An uncertain commit outcome keeps the candidate for safe reconciliation.

Files and MongoDB have separate commit boundaries. The managed file itself serves as recovery evidence for the established startup scan, which replaces the Phase 0 suggested separate operation manifest. Downloads use a checked bounded file handle. Active record keys are protected during cleanup. No secrets, filenames, file contents or filesystem paths are logged by the vault. Files remain in ignored private directories subject to OS access controls.

Origin and Host restrictions remain in place. Mutations require the approved local Origin. Download responses use attachment disposition and private no-store caching. The vault is for a trusted local single-user environment.
