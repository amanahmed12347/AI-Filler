# Post-release extension update

The previous popup required an exact loopback fixture pathname. The worker and content script both enforced that boundary, independently of backend readiness. The new website flow uses Chrome activeTab and scripting permissions. The popup offers authorization for the displayed HTTPS page. The worker verifies the live tab and records the exact Chrome document ID in memory. Start performs the scan. Navigation, tab closure and worker restart invalidate access. Individual approval is required on authorized websites. Incognito is disabled. Existing fixtures retain their previous workflow. [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) · [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting)

The 420 px popup keeps Joby-inspired cream, blue and Inter typography. Compact connection indicators, the current website, the main action and the verified progress counts appear first. AI controls, review history and diagnostics use disclosure sections. Approve and Reject are grouped within each result.

## AI configuration

The local backend reported PROVIDER_MISSING. Configure one provider in backend/.env, using a rotated key and an explicitly selected model. Leave the other provider blank. Restart Express from backend with node --env-file-if-exists=.env src/server.js. When using MongoDB on 27019, keep the corresponding MONGODB_URI shell override. Refresh the popup to check local readiness.

| Provider | Required variables |
| --- | --- |
| OpenRouter | AI_PROVIDER=openrouter, OPENROUTER_API_KEY, OPENROUTER_MODEL in vendor/model format |
| Gemini | AI_PROVIDER=gemini, GEMINI_API_KEY, GEMINI_MODEL with an explicit gemini- model ID |

Direct matching works with AI unconfigured. The release verification used mocked providers. Live AI requires the user's separate approval.

## Scope and files

Website review supports eligible native controls in the top-level document. Custom choice interactions remain fixture-only. Embedded frames, closed shadow roots, restricted Chrome pages, insecure external HTTP pages and sensitive declarations stay manual. Lever itself was not tested. The extension never invokes submission or file upload.

Changed extension files include manifest.json, worker.js, protocol.mjs, direct.mjs, autofill-content.js and popup HTML, CSS and JavaScript. Added Inter assets with their license, the synthetic recruitment fixture and authorization assertions in the operation and browser suites. The original v1.0.0 archive still matches its recorded SHA-256. The eight models and 38 business operations are preserved.

[Synthetic authorization popup](../.local/evidence/post-release/authorization.png) · [Review popup](../.local/evidence/post-release/review.png) · [Compact results](../.local/evidence/post-release/compact-results.png)

## Verification

98 backend, five frontend, and seven extension tests passed, including the final full-system Chromium run. The synthetic recruitment fixture checked pre-authorization denial, no scan on authorization alone, individual approval, no bulk approval, manual and restricted field protection, navigation invalidation, progress counts and no horizontal overflow at 420 and 320 pixels. Existing browser scenarios verified recovery, direct and advanced fixture behavior, mid-write Stop, Retry, Clear, and mocked intelligent autofill and assistant decisions. The build passed and both npm audits reported zero vulnerabilities. The serial browser rerun passed after an earlier run timed out during résumé preview.

Express, Vite and the user's local MongoDB instance were restarted after the isolated checks. The app proxy reports ready.

## Automatic database autofill

The current Start Autofill workflow applies verified local matches automatically. See the [implementation report](AUTOMATIC_DATABASE_AUTOFILL.md) for the updated popup, review behavior and verification.
