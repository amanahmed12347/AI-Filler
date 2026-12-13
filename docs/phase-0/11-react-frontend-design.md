# React frontend plan

Proposed navigation is Profile, Job preferences, Resume vault and Demo form. Private preferences live within Job preferences. Education, work, skills, projects and certifications use sections within Profile, with repeatable add/edit/remove forms. Photo lives alongside identity. Designs are reconstructed from requirements and the supplied reference. Historical screen inventory and routes remain uncertain.

Use feature-local state, a shared REST adapter and revision-aware save flows. Maintain drafts and dirty indicators until server acknowledgement, display field errors and prompt on navigation away from dirty forms. On 412, reload and preserve draft for reconciliation. No stale mutation may apply silently. Render saved state from response DTOs and refresh after import. Use no additional design framework.

Demo form holds synthetic local state, explicit scan/analyze action and mapping review. Assistant shows user instructions, bounded context and a list of pending changes. Pending card exposes field label, current and proposed value, and reason. Approve or edit validates value and snapshot. Reject drops proposal. If target changed, show conflict and request a new proposal. Demo page does not submit to an employer. See [layout](18-ui-layout-specifications.md) and [components](19-component-design-specifications.md).
