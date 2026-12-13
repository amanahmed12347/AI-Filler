# Embedded project management

Profile create may supply projects without IDs. Profile update accepts an ordered full replacement array. Supply an existing public id to retain it or omit id for a new row. An omitted projects field leaves projects intact, and an empty array clears them. Invalid, duplicate and retired IDs cannot be reintroduced. A failed replacement preserves the original list and profile revision.

Example PUT /api/profile/1 with If-Match "2" and body `{"projects":[{"id":7,"name":"Revised study"},{"name":"Fictional dashboard","technologies":["JavaScript"]}]}`. The existing project keeps ID 7. The matching revision is required even for an empty collection replacement.
