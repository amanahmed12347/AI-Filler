# Atlas isolation and Gemini/OpenRouter priority

## Atlas

The working backend remains on local MongoDB. Its Atlas URI validator requires explicit opt-in, an Atlas SRV URI with credentials, the exact database name ai_filler and only supported connection options. The connection helper rejects other database paths before connecting and checks the resulting database name before persistence initialization. Existing schemas, index creation, numeric ID sequences and replica-set transaction handling stay on their existing persistence path. No Atlas connection, migration, deletion, or QuickBite operation was performed.

When fresh credentials are available, an authorized Atlas administrator can restrict the database role to ai_filler and approve the application's network address. Keep the URI and any applicable provider keys only in the ignored backend/.env. The setting below uses placeholders. The local replica-set URI remains the development and test option. [Atlas database user configuration](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/)

```dotenv
MONGODB_ALLOW_ATLAS=true
MONGODB_URI=mongodb+srv://ROTATED_USER:URL_ENCODED_ROTATED_PASSWORD@APPROVED_CLUSTER.mongodb.net/ai_filler?retryWrites=true&w=majority
```

## Mocked AI priority and consent

AI_PROVIDER=priority is configured locally, with live provider activation disabled. The priority service requires an injected mock transport and model catalog to run. Gemini is the first choice. OpenRouter can be tried once after a recoverable outage, quota/rate condition, configured-model unavailability or timeout when the user separately consents to the exact OpenRouter model for that request. Both attempts share a deadline and caller cancellation. Invalid JSON does not cause a second transmission. The analyzer returns verified local mappings and unresolved outcomes even if the priority providers are unavailable.

The existing health operations report provider and selected model, configuration and mock availability separately. The extension shows both providers, separate fallback consent and sanitized provider failures. If a fallback succeeds, the popup reports that it was used. The extension keeps local matching first, retains the serial and verified browser write queue, and independently checks any AI-suggested saved value. Generated answers stay in review.

## Model selection and prerequisites

The selector accepts normalized provider metadata and synthetic evaluation results, rejects stale or conflicting entries, requires zero input and output prices, and screens structured output support, available context and free-tier eligibility. It requires an explicit OpenRouter :free model and accepts the configured model only if it passes these checks. Eligible candidates are ranked by synthetic semantic accuracy, latency and context size. Test model IDs and scores are synthetic. A stale or missing catalog cannot authorize an external call.

For a future eligible deployment, review Gemini model metadata and structured-output support alongside documented free-tier pricing and the account's actual tier. Use OpenRouter's current model catalog pricing, supported parameters and context metadata to build and revalidate the OpenRouter candidate set. Repeat the synthetic evaluation against valid responses and refusals before choosing a model. No live model was evaluated or selected here. [Gemini model metadata](https://ai.google.dev/api/models) · [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [OpenRouter models API](https://openrouter.ai/docs/api/api-reference/models/get-models)

Any future live activation requires account and application eligibility, compatible provider terms and data-handling policies, enforceable free-only controls, confirmed fresh credentials, and request-specific consent. Gemini's developer terms include an 18+ requirement and restrictions for applications likely to be accessed by under-18 users. This implementation leaves live activation disabled. [Gemini API terms](https://ai.google.dev/gemini-api/terms)

## Implementation files

- Backend configuration and provider service. environment.js, database.js, ai/service.js and ai/priority.js.
- Existing API validation and routing. autofill/fields.js, autofill/routes.js, agent/routes.js, agent/assistant.js and resumes/extraction/workflow.js.
- Extension. api.mjs, protocol.mjs, ai-review.mjs, direct.mjs, popup.js and popup.html.
- Verification. ai-priority.test.js, environment.test.js, autofill.integration.js and status-browser.test.mjs.

## Verification results

- Complete backend regression passed 106 tests. The later shared-deadline and pre-driver QuickBite rejection checks also passed in the focused suite.
- Frontend passed all five regressions and the production build. Both dependency audits reported zero known vulnerabilities.
- Nine extension smoke, protocol, operation and native Chromium cases passed. The full-system Chromium scenario passed with real synthetic MongoDB records and mocked Gemini and OpenRouter. It verified direct sequential filling, existing-value protection, separate fallback consent after a simulated Gemini outage, and review before applying generated text.
- Local readiness reports database ready, Gemini and OpenRouter configuration missing and live AI disabled. No Atlas or live inference call was made. All eight models and 38 business API operations remain. The original v1.0.0 archive retained its recorded SHA-256 `f56e72f2182dd733cde748c10325eaf92fb33941700fef43774a63cd6a6ea6ba`.

[Mocked fallback review screenshot](../.local/evidence/phase-13/generated-review.png)
