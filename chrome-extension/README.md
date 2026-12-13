# AI Filler extension

Start the [local MERN stack](../README.md) on the workspace and backend ports 5173 and 8082. In Chrome, open Extensions, enable Developer mode, select Load unpacked and choose this folder. The popup checks local readiness and can open the workspace.

For the communication test, open the [local fixture](http://127.0.0.1:5173/extension-fixtures/connection.html), open the extension popup and select **Local fixture tools → Test active fixture**. The second fixture is also eligible. The inactive fixture verifies the restriction.

Run the deterministic tests from the project root.

```powershell
node --test chrome-extension/tests/foundation.test.mjs
```

With the app running and Playwright Chromium available, run `node --test chrome-extension/tests/unpacked.test.mjs`. The synthetic offline/profile suite needs port 8082 free and a local replica set. Set MONGODB_LOCAL_PORT when using a non-default replica-set port and run `node --test chrome-extension/tests/status-browser.test.mjs`.

The arrow icon is an original geometric asset provided as local PNGs at 16, 32, 48 and 128 pixels. [Manifest permissions](../docs/phase-11/03-manifest-and-permissions.md)

## Try direct autofill

With the development stack running and a synthetic profile saved, reload the unpacked extension, then open the native or React fixture in the active tab. Open the toolbar popup to start autofill. Verified saved values are filled automatically and appear under **Results**. Clear resets results and preserves page values.

[Native fixture](http://127.0.0.1:5173/extension-fixtures/autofill.html) · [React-controlled fixture](http://127.0.0.1:5173/extension-fixtures/react.html) · [Phase 12 report](../docs/phase-12/16-phase-12-report.md)

## Try advanced autofill

Open the local advanced fixture with the extension loaded and a synthetic profile saved. Open the toolbar popup to fill unique saved matches in eligible choice groups. Optional AI review displays the configured provider, model and eligible questions and requires explicit consent. Use an isolated mocked backend for AI testing.

[Advanced fixture](http://127.0.0.1:5173/extension-fixtures/advanced.html) · [Phase 13 report](../docs/phase-13/17-phase-13-report.md)

## Authorize a website

Reload the unpacked extension, open it from the toolbar on an eligible HTTPS application page, and choose **Authorize this page**. Authorization starts the sequential queue immediately. Reopening the popup shows the current operation or its result. Open **Review** for ambiguous mappings or AI proposals that require your judgment. [Implementation report](../docs/SEQUENTIAL_AUTOFILL.md)
