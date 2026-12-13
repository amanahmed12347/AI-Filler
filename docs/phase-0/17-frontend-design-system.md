# Frontend design system

Primary reference is the complete [Joby Aviation style reference](../design-reference/joby-aviation-reference.md). Use its warm cream and carbon foundation, typography driven by scale, quiet outlines, low-emphasis dividers and warm card elevation. The source centers photography and oversized marketing compositions. AI Filler uses task forms, review panels and user-provided profile photos only. The user's design brief calls for an 8px button radius for actions, which resolves the source guide's separate pill CTA example.

| Source token | Value | AI Filler use |
|---|---|---|
| Parchment Cream | #f5f4df | Default canvas, input and card base |
| Carbon Ink | #0e1620 | Text, headings, hairline tint |
| Pale Sky | #c1dfef | Secondary surface for review or progress |
| Shadow Khaki | #abab9c | Warm shadow tint |
| Electric Blue | #007ae5 | Sparse, redundant progress accent |
| Deep Cobalt | #1c3f99 | Limited secondary accent |
| Outlined Action | #083e6f | Outlined controls and underlined links |
| Sunset Orange | #eb6110 | Optional small warm accent |
| Peach Glow | #ffd9c9 | Optional callout surface with Carbon Ink |
| Signal Blue | #319fff | Optional small icon highlight |

Use Inter Display headings, Inter prose and controls. These substitutions are suggested by the source and required by the brief. Self-host legally licensed fonts during implementation. Use 400–550 weights. Captions 12/1.3, labels 14/1.4, body 16/1.5, intro 18/1.4, section 28/1.2 and headings 40–64/1.05. Reserve up to 80 for a short suitable editorial heading; forms default to 40–48. Use −0.01em body and −0.02em to −0.03em display tracking. The app relaxes source line heights for dense forms and drops 207px display.

8px rhythm uses 8/16/24/32/40/56/80 px. Content max 1200 px with 32 px desktop and 16 px mobile gutters, 24–40 px card padding, compact popup at 8–16 px. Rounded cards 16 px and buttons 8 px. Use 1px Carbon Ink opacity for nonessential separators. Inputs and focus indicators use stronger contrasting outlines. Use a subtle low-opacity khaki shadow for elevated dialogs. Use CSS custom properties in frontend/src/styles/tokens.css and distribute shared values to the extension from the same palette during implementation.

Focus uses visible Outlined Action ring with cream separation. Errors pair text and icons with optional Peach Glow. Success uses text and a check icon on cream or sky. Disabled actions use native disabled semantics and legible explanation as needed. Verify 4.5:1 normal text, 3:1 large text and UI component edges/focus as applicable. Ensure high-contrast and keyboard support, reduced motion and status text independent of color. These semantic states and responsive rules are AI Filler adaptations. Reference-derived styles guide the future visual QA comparison.
