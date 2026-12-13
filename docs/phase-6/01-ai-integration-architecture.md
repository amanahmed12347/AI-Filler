# AI integration architecture

Future backend feature services call createAiService from backend/src/ai/service.js with explicitly supplied system instructions, task content and optional JSON Schema. One selected adapter constructs the provider-specific REST request. The common transport bounds the request duration and response size. Errors and success metadata are normalized before returning to the caller.

| Module | Responsibility |
|---|---|
| config.js | Selected-provider settings and offline readiness |
| service.js | Request contract, adapter selection and normalized output |
| openrouter.js | Chat Completions request and response mapping |
| gemini.js | generateContent request and response mapping |
| transport.js | Native fetch, byte bounds, deadlines and cancellation |
| errors.js | Safe internal error codes and suggested future HTTP status |

This infrastructure is internal. Express routes, startup, Mongoose and file storage are independent of AI configuration. Business API progress stays at 32 of 38.
