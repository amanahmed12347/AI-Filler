# Gemini adapter

The adapter POSTs to the official Generative Language v1beta models/{model}:generateContent endpoint. The API key is sent through x-goog-api-key. User text goes in contents/parts and system instructions in systemInstruction. generationConfig carries maxOutputTokens, optional temperature and JSON settings when requested. JSON mode uses responseMimeType and a supplied schema is passed as responseJsonSchema.

The first candidate must finish with STOP. Visible text parts are concatenated in order. Thought parts are excluded. Prompt blocking, candidate blocking, token-limit termination, empty text and malformed data produce distinct errors. The adapter leaves safety settings at provider defaults and never retries a blocked or malformed response. Model-specific thinking controls are deferred.

[generateContent reference](https://aistudio.google.com/api-reference/generate-content) · [Structured output capabilities](https://aistudio.google.com/docs/structured-output) · [API key guidance](https://aistudio.google.com/docs/api-key) · [Troubleshooting](https://aistudio.google.com/docs/troubleshooting)
