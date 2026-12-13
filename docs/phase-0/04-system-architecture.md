# System architecture

React/Vite listens on 127.0.0.1:5173. Express listens on 127.0.0.1:8082. MongoDB uses a local private connection. Standardize on the literal loopback origin. Express modules share a process and follow route → validator → service → Mongoose or storage adapter. Outbound provider calls originate only in Express.

| Boundary | Responsibility |
|---|---|
| React | Profile editing, resume vault, demo and user approvals |
| MV3 popup → service worker | User commands, progress and loopback HTTP |
| Service worker → content script | Active-tab operation messages, targeted values and DOM receipts |
| Express → MongoDB | Profiles, preferences, records, file metadata |
| Express → private storage | Stream uploads and downloads, stage and reconcile file changes |
| Express → providers | Purpose-specific projections, timeouts, validated structured responses |

Plan directories and entry points.

| Path | Planned contents |
|---|---|
| backend/ | src/app.js, server.js, config/, modules/, storage/, ai/ |
| frontend/ | src/App.jsx, api/, features/, components/, styles/ |
| chrome-extension/ | manifest, popup, service worker and detection/fill modules |
| test-pages/ | Synthetic browser fixtures |
| tests/ | Backend, React and browser suites and fixtures |
| docs/ | Specifications and permanent evidence |

Use a local single-node replica set for transaction-dependent operations, with installation details decided during approved setup. Use a version header on profile-bound writes where snapshots span multiple records. Check origin and Host separately, restrict content types and cross-origin reads and mutations, and disable remote binding. See [privacy](12-security-and-privacy.md).
