# Primary resume management

The first upload becomes primary. Later uploads create additional records without changing the existing selection. PUT /api/resumes/{id}/primary validates the owner, then clears the previous primary and marks the target within the same MongoDB transaction. Selecting the same primary again succeeds and preserves its ID and selection. Profile revision advances through the shared transaction helper. The published vault contracts do not require If-Match on resume mutations.

Deleting the primary promotes the newest remaining upload, using descending ID for timestamp ties. Deleting the last resume leaves an empty list. A profile-level write lock and the existing partial unique index enforce at most one primary, including concurrent upload, selection and deletion.
