# Resume listing and download

GET /api/resumes requires a profile. An empty vault returns data []. Saved results are ordered by uploadedAt descending and public id descending for timestamp ties. The DTO contains id, originalFilename, contentType, sizeBytes, uploadedAt and isPrimary. A record remains in the list if its file is missing.

Example metadata `{"id":3,"originalFilename":"Fictional résumé.pdf","contentType":"application/pdf","sizeBytes":378,"uploadedAt":"2026-12-11T00:00:00.000Z","isPrimary":true}`.

GET /api/resumes/3/download validates the safe integer ID, owner and stored file. The checked file handle streams original bytes with attachment disposition, safely encoded Unicode filename, correct media type, Content-Length, no-store and nosniff. Missing metadata or bytes returns 404. Mismatched stored size returns a sanitized 500 before streaming.
