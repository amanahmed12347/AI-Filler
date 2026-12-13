# Component specifications

Use shared CSS custom properties for spacing, typography, surfaces, outlines and states. Every interactive control has hover, focus-visible, active and appropriately disabled states. Use native controls first.

| Component | Structure and behavior |
|---|---|
| App navigation | Semantic named nav, text links, current-page indication via aria-current plus underline, keyboard order follows layout |
| Page and section headings | One H1 per screen, H2 sections with contextual actions, Inter Display and responsive sizes |
| Inputs, textarea, select | Permanent label and optional hint/error connected by IDs, suitable input types, full-width textarea, native select, outlined focus and invalid state |
| Checkbox and radio | Native control, clickable label, fieldset/legend for groups and explicit checked state |
| Outlined button and icon button | Outlined Action strokes and 8px radius, 44px targets where practical, icon-only controls have accessible names, contextual actions may wrap |
| Upload area | Visible native file picker with optional drop area enhancement, file type/limit text, progress and error output |
| Profile and records | Group with H2 and edit action. Shared record shell for education, experience, projects, skills and certifications with meaningful headings, summary details and contextual edit/delete |
| Resume row | Filename and readable metadata, current primary text, context-specific labeled actions |
| Dialog | Accessible name, initial focus on safe action or heading, trap while open, Escape and restore focus on close |
| Loading, empty, error and success | Stable placeholder region, aria-busy for affected region, relevant empty action, error with recovery, polite success summary |
| AI answer review | Target, suggestion, source and note with explicit apply/reject. Unavailable or stale state gives a textual reason |
| Assistant proposal card | Existing and proposed values, reason and approval status. Edit can validate before apply. Recheck current value before approval |
| Autofill progress | Ordered state, textual processed and verified counts, review remaining and controls. Throttle live-region announcements |

Acceptance checks include 320px reflow, native keyboard interaction, dialog focus restoration, readable disabled labels and non-color status cues. Check shared design across React and popup against the [design system](17-frontend-design-system.md).
