# Resume vault architecture

Express mounts the resume vault at /api/resumes. Routes validate caller and request, invoke the existing profile-scoped persistence helper, and serialize through existing DTOs. Startup initializes the resume file namespace alongside photos, using the same managed storage and multipart helpers. Each document has one MongoDB metadata record and a private file with an opaque key. Profile deletion captures all owned storage keys before deleting the corresponding records.

The resume scope uses the configured private root and the existing hashed host/database namespace, with separate photos and resumes folders. No environment variables or entities were added. Changes to the frontend are outside this phase.
