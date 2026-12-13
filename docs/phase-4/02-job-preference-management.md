# Job preferences

GET returns 404 without a profile. A profile with no preferences gets only the four empty collection defaults: desiredJobTitles, employmentTypes, workModes and preferredLocations. No ID is allocated for that response. A saved record uses its numeric id and preserves null, false, zero, blank optional text and omitted values.

PUT uses the profile revision, upserts the single owned JobPreferences document and preserves its public ID. Omitted fields are retained. The salary object can update individual fields, while explicit null clears it. Supplied location lists replace the previous list and sort by priority. An empty list clears it. Location labels and priority ranks must be unique, with at most three locations. Name comparison uses the existing Unicode-normalized case-insensitive rule. The schema validates currency, amounts, dates, modes and types.

Fictional PUT body `{"noticePeriodDays":0,"willingToRelocate":false,"willingToTravel":null,"preferredLocations":[{"location":"Example City","priority":1}]}`. For revision zero use If-Match `"0"`. A successful upsert returns 200 with the saved record and a new revision ETag.
