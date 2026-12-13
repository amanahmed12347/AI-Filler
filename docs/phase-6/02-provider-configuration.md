# Provider configuration

Set configuration in the ignored backend/.env file or the server process environment. The existing Node environment-loading command loads it. Only the selected provider's key and model are required. No model has been preselected.

| Variable | Value |
|---|---|
| AI_PROVIDER | openrouter or gemini; leave blank to disable |
| OPENROUTER_API_KEY / OPENROUTER_MODEL | Server-side key and explicit provider/model identifier |
| GEMINI_API_KEY / GEMINI_MODEL | Server-side key and Gemini model ID; optional models/ prefix is stripped |
| OPENROUTER_ENDPOINT | Official HTTPS Chat Completions URL, with other endpoints rejected |
| OPENROUTER_JSON_FALLBACK | false by default; true enables one conditional JSON-object compatibility retry |
| AI_TIMEOUT_MS | 30,000 default; valid range 1–120,000 |
| AI_MAX_OUTPUT_TOKENS | 4,096 default; valid range 1–65,536, subject to model limits |
| AI_MAX_RESPONSE_BYTES | 1,048,576 default; valid range 1,024–4,194,304 |
| AI_TEMPERATURE | Unset by default; optional numeric 0–2 when supported |
| AI_STRUCTURED_OUTPUT | json by default, or text |

Readiness reports configured, missing or invalid without contacting a provider. Configuration does not validate live model availability. Previously exposed credentials were not used. [OpenRouter authentication](https://openrouter.ai/docs/api/reference/authentication) · [Gemini API keys](https://aistudio.google.com/docs/api-key)
