# Private preference

The existing JobPreferences subdocument holds the optional user-provided value. The restricted GET defaults to `{"optIn":false}`. Explicit opt-in and an optional value can be saved through PUT. Omitting value while opted in preserves the existing value. Explicit null clears the value while retaining opt-in. Opt-out clears the stored value and disallows a supplied value in the same request. Ordinary profile and preference writes reject private fields.

Both private routes are local and no-store. PUT requires the approved Origin. GET checks the configured Origin or a same-origin browser fetch with a Referer from the configured frontend, allowing requests via the Vite proxy. Host checks run before route processing. The private DTO exposes only optIn, the value when applicable and updatedAt. It is separate from ordinary serializers and does not enter provider prompts.

Fictional withdrawal request body `{"optIn":false}`. A successful 200 response contains `{"optIn":false,"updatedAt":"2026-12-11T00:00:00.000Z"}` in data. No inference or demographic classification is performed.
