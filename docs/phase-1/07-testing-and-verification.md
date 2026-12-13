# Testing and verification

Verified December 10, 2026 with the commands in the [README](../../README.md).

| Check | Actual result |
|---|---|
| Backend node:test and Supertest | 11 passed. HTTP headers and envelopes, readiness, unknown routes, malformed/oversize JSON, origin/Host/preflight, sanitized errors, environment, connection failure and bind-failure cleanup. |
| Mongoose replica-set integration | 2 passed. Committed synthetic transaction, isolated database cleanup, readiness transition and repeat-safe HTTP shutdown. |
| Playwright Core with installed Edge | 1 passed. Real proxy response, React rendering, CSS and font loading, keyboard focus and 320px reflow. Loading and error variants used controlled browser responses. |
| Live endpoints and port bindings | 200 direct liveness, 200 direct readiness and 200 proxied readiness. All three listeners used 127.0.0.1. After stopping MongoDB, liveness was 200 and readiness 503. |
| Vite production build | Passed. 18 modules transformed. Static output includes the HTML, JS, CSS and WOFF2 assets. |
| Clean lockfile installs | Both npm ci checks passed in isolated copies of the manifests and locks. |
| npm audit | Backend and frontend each reported 0 known vulnerabilities, including dev packages. |
| Preservation | Git ignore fixture passed for nine excluded paths and allowed .env.example. Credential pattern scan found no matches in versionable files. All 21 preserved planning/reference hashes matched. |
| Shutdown | MongoDB reported code 0 and Express logged closure of HTTP and MongoDB. Vite and Express terminals exited after Ctrl+C. |

The final test count is 14 passed, 0 failed, 0 skipped and 0 blocked. Application features and future browser extension behavior remain outside Phase 1. Browser capture is in [.local/evidence](../../.local/evidence/phase-1-desktop.png).
