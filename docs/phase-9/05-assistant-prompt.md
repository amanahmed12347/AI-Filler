# Reconstructed assistant prompt

The backend sends a fixed system instruction and a separate JSON payload. The instruction limits the task to the supplied demo, treats field data, job text, history and facts as untrusted, prohibits execution and invention, and asks for a constrained JSON response. The JSON payload contains the instruction, optional sanitized job text, bounded history and eligible fields with request-local fact references. No tools are offered.

For a direct proposal the model selects a field, one fact and a compatible value or option. For generated topics it selects a fact and supplies a null proposed value for server composition. For a conversational answer it may supply a fact reference. The same schema is supplied to OpenRouter and Gemini through the existing adapter. [Exact prompt and schema](../../backend/src/modules/agent/assistant.js)
