# Profile management

POST allocates a numeric ID and writes the singleton. Concurrent creation returns one 201 and one 409. GET returns 404 when empty. PUT merges supplied top-level fields with the stored profile and requires a quoted If-Match revision. DELETE requires the same revision and transactionally removes related database records. Successful writes return the resulting revision in ETag.

Example request: POST /api/profile with Origin http://127.0.0.1:5173, Content-Type application/json and body `{"firstName":"Éva","lastName":"Example","phone":"00123"}`.

Example 201 response: `{"success":true,"message":"Profile created.","timestamp":"2026-12-11T00:00:00.000Z","data":{"id":1,"revision":0,"fullName":"Éva Example","firstName":"Éva","lastName":"Example","phone":"00123","projects":[],"otherLinks":[],"createdAt":"2026-12-11T00:00:00.000Z","updatedAt":"2026-12-11T00:00:00.000Z"}}`.

The extension projection request is rejected until a registered extension consumer exists. The ordinary local DTO retains editable fields and redacts internal IDs and storage keys.
