# Profile photos

POST expects multipart/form-data with exactly one file part named photo, If-Match and the approved local Origin. It accepts JPEG or PNG no larger than 5 MiB. Multer bounds the upload. Sharp verifies the decoded type against the declared MIME, checks dimensions and decodes pixels to catch corrupt content. The pixel ceiling is 16 million and either dimension is limited to 8192 pixels. The original validated bytes are stored. The filename is ignored.

A fictional success returns `{"success":true,"message":"Photo saved.","timestamp":"2026-12-11T00:00:00.000Z","data":{"contentType":"image/png","size":96,"updatedAt":"2026-12-11T00:00:00.000Z"}}`.

GET returns the image bytes with the stored media type, inline disposition, no-store, nosniff and revision ETag. Missing profile, metadata or bytes yield a 404 JSON envelope. DELETE clears metadata and removes the file, leaving the profile and other records untouched. A missing file with existing metadata can still be cleared. Repeated delete returns 404 with a current revision.
