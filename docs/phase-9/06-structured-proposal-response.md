# Structured proposal response

The standard 200 envelope has success, message, timestamp and data. Data contains intent, message, proposedChanges, warnings and provider. Provider can be null for a local response. The schema sent to the model includes source references and limits status to PENDING_APPROVAL. The public response omits source references and uses server-controlled explanation text.

```json
{
  "intent": "PROPOSE_CHANGES",
  "message": "Review each proposed change before applying it.",
  "proposedChanges": [{
    "fieldId": "first",
    "fieldLabel": "First name",
    "existingValue": "",
    "proposedValue": "Taylor",
    "reason": "Matches a permitted saved profile value.",
    "status": "PENDING_APPROVAL"
  }],
  "warnings": [],
  "provider": "openrouter"
}
```

Choice proposals can include optionLabel. Existing values can be strings, finite numbers, booleans, string lists or null according to the validated snapshot. An omitted existing value is represented by null; explicit false, zero and empty string are preserved.
