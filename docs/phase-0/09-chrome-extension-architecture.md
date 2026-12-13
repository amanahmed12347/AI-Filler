# Chrome extension architecture

Manifest V3 uses activeTab, scripting and storage plus the loopback backend host permission scoped by extension code to port 8082. No broad site access, persistent injection or remote executable code. Use browser-mediated user activation before injecting. Handle restricted pages, cross-origin frames and closed roots as unsupported. MVP scans the top document and its open shadow roots. Photo and resume attachment remain manual.

| File | Role |
|---|---|
| manifest.json | Popup, worker, minimal permissions and local assets |
| popup.html / popup.css / popup.js | Accessible controls, shared design language, start/scan/review, receipt counts and recovery |
| background.js | Authenticate message context by sender, inject modules, coordinate per-tab operations, own loopback HTTP |
| content.js | Scan and fill orchestration within the active document, event observation and verification receipts |
| formDetector.js | Collect eligible inputs, accessible labels, groups and context |
| directMatcher.js | Resolve deterministic profile facts and return rule/reason |
| fieldMapper.js | Normalize field metadata, align and validate mappings |
| formFiller.js | Write text/native controls through supported events and verify |
| dropdownHandler.js | Handle native selects and allowlisted observable custom patterns |
| choiceHandler.js | Resolve radio and checkbox groups and verify results |
| fieldPointer.js | Map session-local IDs to fresh element references and detect stale identity |

Popup requests carry action, tab and operation ID. Worker derives active tab and validates expected document/frame/sender for responses. Content scripts receive only purpose-limited profile data or targeted values, kept in isolated memory. Page scripts never receive provider/API access. Receipts contain logical ID, status and counters. Store operation phase and counters in chrome.storage.session with trusted contexts only. Keep per-field snapshots in content memory, discard stale state on navigation, tab close and Clear. On worker suspension, recover persisted counters and mark interrupted work retryable. Avoid persistence of form values and discard operation state when context changes.

State transitions are idle → scanning → direct → AI fallback → review or complete. Stop aborts requests and invalidates run token. Retry rescans eligible unfinished fields. Clear resets run results, proposals and counters while preserving page values. These are proposed semantics pending historical confirmation. See [autofill engine](10-autofill-engine-design.md).
