# Model selection and capabilities

The following are candidates for a later approved evaluation. No default is configured. Advertised capacity and prices were checked on December 11, 2026. They do not establish account access or output quality.

| Provider and candidate | Documented capacity | Published standard pricing notes | Potential evaluation |
|---|---|---|---|
| OpenRouter openai/gpt-4.1-mini | 1,047,576 context, 32,768 completion, schema outputs | Listed $0.40 input / $1.60 output per million tokens | Candidate across extraction, mapping and proposed changes |
| OpenRouter openai/gpt-5-nano | 400,000 context, 128,000 output at model level, structured outputs | Listed $0.05 / $0.40 per million | Lower-cost comparison for small mapping batches; test extraction and proposal accuracy separately |
| Gemini gemini-3.5-flash-lite | 1,048,576 input, 65,536 output, structured outputs | Free tier listed subject to eligibility and rate limits; paid $0.30 / $2.50 per million | First candidate for simple extraction and mapping with explicit validation |
| Gemini gemini-3.8-flash | 1,048,576 input, 65,536 output, structured outputs | Free tier listed subject to eligibility; paid $0.75 / $3.75 per million through December 2026, scheduled $1.50 / $7.50 in January 2027 | Comparison for ambiguous mapping, more demanding extraction or change proposals |

OpenRouter endpoint availability and supported settings may differ by host. Its free variants and credit limits are separate from the paid candidates above. Gemini rate limits vary by project, model and usage tier. Gemini output pricing can include thinking tokens. Check model-specific sampling rules for GPT-5 Nano before overriding temperature. Use the provider's supported schema subset and leave temperature unset until the selected model is approved. Do not infer production eligibility, quality or data retention from a listed price.

[OpenRouter Mini](https://openrouter.ai/openai/gpt-4.1-mini) · [OpenRouter Nano](https://openrouter.ai/openai/gpt-5-nano) · [Nano model limits](https://developers.openai.com/api/docs/models/gpt-5-nano) · [OpenRouter limits](https://openrouter.ai/docs/api_reference/limits) · [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash) · [Gemini pricing](https://aistudio.google.com/docs/pricing) · [Gemini rate limits](https://aistudio.google.com/docs/rate-limits)
