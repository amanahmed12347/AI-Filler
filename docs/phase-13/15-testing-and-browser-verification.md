# Testing and browser verification

The browser scenario exercises the real local backend with an isolated synthetic profile and a mocked provider transport. Backend suites also test both existing AI adapter implementations. The worker test simulates the browser API to deterministically stop while verification of a dispatched write is pending.

| Coverage | Assertion |
| --- | --- |
| Prior test-count reconciliation | The 98 backend tests and the separate frontend connection check account for the historical total of 99. |
| Native and React | Exact text and select values apply, duplicate options remain empty, and React renders the verified controlled value. |
| Advanced choices | An approved radio, checkbox and ARIA listbox option become selected. The protected authorization group remains untouched. |
| Shadow DOM and dynamic changes | A nested open-root input fills. Inserted and replaced inputs stay empty pending a new scan, and the old proposal becomes stale on application. |
| AI fallback | The mock receives unresolved professional questions only after consent. The generated answer stays empty until approved. |
| Assistant | Its own consent is required. The browser rejects one proposal and applies an explicitly edited textarea proposal. |
| Stop, Retry and Clear | Browser scenarios preserve existing native and advanced values. The deterministic worker test stops during a dispatched write and verifies that the next write never begins. |
| Security and lifecycle | The browser checks the exact extension Origin, unauthorized Origin and missing provider authorization, fixture allowlist, absence of submit events, tab isolation, navigation invalidation and worker recovery. |

The browser suite opened the registered popup document in unpacked Playwright Chromium 159.0.8154.6. The Firefox and Chrome toolbar surfaces, full screen-reader use and independent browser-level timing of a mid-write stop remain unverified. The mid-write case is covered with deterministic browser-API mocks.
