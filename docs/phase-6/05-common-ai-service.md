# Common AI service

createAiService accepts an optional environment and injectable transport. readiness returns local configuration state, provider, model or safe issue code. generate accepts systemInstructions, taskContent, optional mode, responseSchema, maxOutputTokens, timeoutMs and AbortSignal. Per-request limits can shorten or reduce configured maxima. The combined task and system input are capped at 128 KiB, and serialized schema at 32 KiB.

Synthetic example: `await ai.generate({taskContent:'Name a fictional shape.',mode:'json'})`. A mock can return provider openrouter, model synthetic/model, content `{"shape":"triangle"}`, that object in json, and status COMPLETED. Numeric usage fields and safe request identifiers are optional.

JSON mode appends a generic object-output instruction, parses one complete JSON object, and rejects fenced text, arrays, null and prototype-related keys. It does not invent values or validate business facts. Callers in later phases perform domain schema checks and enforce consent and review before any application changes.
