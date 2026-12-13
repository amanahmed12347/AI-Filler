# Local environment verification

The local integration uses React at 127.0.0.1:5173 and Express at 127.0.0.1:8082. Another process occupied 27018, so Phase 14 uses an isolated aiFiller replica set at port 27019, a generated test database and disposable private storage. [Startup](../../README.md)

Node v24.24.0 was observed. The backend environment example binds to loopback and makes AI and Atlas optional. Verification injected only local test configuration or a mocked provider transport. To reproduce the end-to-end run with an existing authorized aiFiller replica and Vite on 5173, leave port 8082 available and run node --test chrome-extension/tests/status-browser.test.mjs from the project root. Set MONGODB_LOCAL_PORT when the replica uses 27019. The test starts and stops its own backend and drops its generated fixture database.
