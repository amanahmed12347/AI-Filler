# Automated testing and browser verification

Run the deterministic suite using `node --test chrome-extension/tests/foundation.test.mjs`. The unpacked browser suite uses Playwright Chromium with the loopback app running. [Loading unpacked](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) · [Extension end-to-end testing](https://developer.chrome.com/docs/extensions/how-to/test/end-to-end-testing)

Final regression counts include 98 backend tests, five frontend tests, three deterministic extension tests and two unpacked browser scenarios. Both npm audits reported zero vulnerabilities. Chromium exercised popup document loading, assets, status, malformed request rejection, fixture acknowledgement, isolation, navigation invalidation and workspace opening. The dedicated status scenario verified offline, missing and available profile states. Browser zoom was set and read back at 200% for Profile and Demo. Full screen-reader testing remains unverified. Live provider and Atlas checks remain outside this run.

Chromium reported that the worker stopped, and the next popup request recovered the fixture flag from session storage. Playwright opened the registered popup document directly. Browser-toolbar placement and screen-reader behavior were not exercised.
