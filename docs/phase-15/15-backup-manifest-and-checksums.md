# Backup manifest and checksums

The archive lives outside the working tree. Its adjacent UTF-8 JSON inventory lists each archived path, byte size and SHA-256, and its SHA-256 sidecar identifies the ZIP. The digest is external because embedding it inside the archive would change the archive itself.

The versioned ZIP is AI-Filler-MERN-v1.0.0-source.zip. On this workstation it is stored under C:/MERNSTACK- Projects/AI-Filler-Releases/v1.0.0. The matching manifest, SHA-256 sidecar and RELEASE-VERIFICATION.md accompany it.

Final ZIP SHA-256 is f56e72f2182dd733cde748c10325eaf92fb33941700fef43774a63cd6a6ea6ba. The archive inventory contains 382 files and the archive size is 3,525,453 bytes. Both ZIP contents and isolated extraction matched the size and SHA-256 for every entry.
