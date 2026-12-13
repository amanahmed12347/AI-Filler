# Education management

GET lists records ordered by ascending public ID. POST requires institution and an existing profile. PUT and DELETE scope the numeric ID to the singleton and check If-Match. Mongoose checks date precision, graduation year and current-study consistency.

Example POST body `{"institution":"Example College","startDate":"2024-02","endDate":"2024-02-29","isCurrent":false}`. A valid POST returns 201 with the saved record and numeric id. No retry key was specified in the approved contracts. A repeated valid POST may create a distinct record.
