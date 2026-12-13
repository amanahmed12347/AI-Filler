# UI layout specifications

Use a cream application shell with a compact text navigation bar and hairline separator. Align headings and forms to the same left edge. At approximately 800px, collapse multi-column groups and wrap actions. Keep keyboard focus in DOM order and verify at 320px and 200% zoom. Use compact groups on small screens and place review beside the working area only when space permits.

| Screen or section | Layout and interaction |
|---|---|
| Profile | Intro heading and contextual save feedback. Desktop identity and photo side by side. Single-column identity on phones. Show empty-profile action and accessible delete confirmation. |
| Personal information | Group explicit names, email/phone, location and address. Keep DOB optional and private. Show per-field help only when needed. |
| Professional information | Headline, role, experience and employment status in pairs. Full-width summary, education/skill summaries and social links. |
| Structured education | Compact record headers with institution, degree and dates, edit inline and current-study toggle. Add/edit/detail actions stay with the record. |
| Experience, skills, projects and certifications | Use repeatable record rows across sections. Show dates/current flag for experience, proficiency for skills, links/technologies for projects and issuer/expiry for certificates. Use one editing area per section and a confirmation for destructive actions. |
| Job preferences | Group desired titles/types/modes, priority-ordered locations with three slots, compensation, availability and mobility. Use review help for authorization/sponsorship data. |
| Private preferences | Separate clearly labeled opt-in section, expose fields only after opt-in, show why they are stored and confirmation of clearing after opt-out. |
| Resume vault and upload | Heading and file-picker action, upload restrictions and progress above rows with name, size, date, primary status and download/delete. |
| Resume extraction and import | Parse disclosure, eligible text preview, then split saved versus proposed values. Group repeatables by entity. Inline conflict labels, per-item selection and explicit import action. Show successful summary and refresh profile. |
| Demo form and autofill analysis | Left form, right review pane at wide widths, stacked when narrow. Report processed vs verified with explicit action and review queue. Keep form editable and block stale changes. |
| AI assistant and proposals | Instruction input beneath optional job context. Show proposals with existing/proposed values and rationale. Approve/edit/reject alongside each item. Show stale state and allow regeneration. |
| Chrome popup | Compact 320–360px cream panel, title and connection status, scan/autofill actions, Pale Sky progress area with two numeric counts and review outcomes. Show Stop while running and Retry/Clear when relevant. List only explicitly authorized repeatable writes. |

Loading states retain stable regions. Empty states have one relevant action. Error states retain draft input. Focus the first invalid field on validation failure and announce operation summaries without moving focus for every update.
