# Phase 10 frontend handoff

Use the relative /api base via the Vite proxy. Unwrap success, message, timestamp and data. Handle the error envelope by HTTP status. Display inline validation, missing profile, conflict, loading, cancellation, empty and unavailable states.

| Experience | API behavior |
| --- | --- |
| Dashboard profile and repeatables | Read profile before editing. Use the active numeric IDs. Send the returned revision as If-Match wherever required. Refresh after conflicts and preserve unsaved input. Projects use the profile update. |
| Job and private preferences | Use dedicated endpoints. Require explicit private opt-in, erase the value on opt-out and keep it out of autofill and assistant UI. |
| Photo and resume vault | Send multipart with field photo or resume. Let the client supply the boundary. Read successful downloads as binary, preserve attachment filenames and release object URLs. Handle rejected type and missing file states. |
| Resume extraction | Preview the permitted text before consent. Send the preview token for generation. Show candidate warnings, allow selection and edits, and use explicit approval plus draft If-Match to import. |
| Autofill demo | Use the Phase 8 snapshot, honor classifications and options, and show reviewed results. Distinguish the user’s stop action from provider errors. |
| Demo assistant | Read health, capture provider/model consent for the current snapshot, and display messages and warnings as plain text. Show field, old value, proposed value and reason. Approve individually, dismiss, or cancel. Before applying an approved edit locally, check the snapshot, field eligibility and current choice availability. Never submit automatically. |

Start with the existing Vite foundation and the approved Joby Aviation-inspired tokens, typography, layout and component guidance. Phase 10 should render populated and empty states, focus-visible controls, keyboard navigation, responsive layouts, text announcements and reduced motion.

[Route inventory](12-complete-backend-api-inventory.md) · [Frontend design](../phase-0/11-react-frontend-design.md) · [Design system](../phase-0/17-frontend-design-system.md) · [Layouts](../phase-0/18-ui-layout-specifications.md) · [Components](../phase-0/19-component-design-specifications.md) · [Joby reference](../design-reference/joby-aviation-reference.md) · [Extraction consent](../phase-7/03-consent-and-preview-contract.md) · [Autofill contract](../phase-8/02-field-analysis-request-contract.md)
