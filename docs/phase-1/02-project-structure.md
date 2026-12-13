# Project structure

| Path | Foundation |
|---|---|
| backend/src/app.js | Express app factory for direct test import |
| backend/src/server.js | Listener, startup and signal-based shutdown |
| backend/src/config/ | Environment validation and Mongoose lifecycle |
| backend/src/utils/response.js | Common JSON response envelope |
| backend/scripts/ | Init and stop commands for the dedicated replica set |
| backend/tests/ and backend/verification/ | HTTP/configuration tests and opt-in live MongoDB suite |
| backend/.env.example and package manifests | Local configuration and reproducible packages |
| frontend/index.html and vite.config.js | React entry and loopback Vite proxy |
| frontend/src/ | Minimal connection screen, CSS tokens and font asset/license |
| frontend/tests/ | Real Edge verification through the dev proxy |
| chrome-extension/, test-pages/ and tests/ | Empty local directories reserved for later phases |
| docs/phase-1/ | Environment, design and verification evidence |

The 20 Phase 0 plans and Joby source were preserved byte for byte. The six existing permanent tracking files were updated.
