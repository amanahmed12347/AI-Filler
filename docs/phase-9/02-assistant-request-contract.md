# Assistant request contract

POST /api/agent/chat requires application/json and the configured dashboard Origin. Use the dashboard origin even when calling through the Vite proxy.

```json
{
  "message": "Suggest my first name for the demo field.",
  "formContext": [{"fieldId":"first","label":"First name","type":"text","currentValue":""}],
  "authorization": {"consent":true,"provider":"openrouter","model":"mock/model"}
}
```

Message is required and supports 2,000 characters. Optional jobDescription supports 4,000 characters. Optional history supports six user/assistant turns with content up to 1,000 characters per turn. Use the Phase 8 descriptor, including options for choice fields and unique field IDs. It accepts 1–20 fields and up to 30 options per field with 200-character labels and values. Unknown keys are rejected. Provider and model must match the server’s current configuration. The example model is fictional. [Field descriptor](../phase-8/02-field-analysis-request-contract.md)
