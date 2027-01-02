# Designs

New screens are drawn in code, organised like the Pen.dev file. `cremilo.pen` stays as the reference.

The first set is the rate screens (CRE-71): 14 states, redrawn from the Pen.dev originals.

## Screenshots

```
pnpm designs:shots
```

Playwright opens every mockup under `flows/` at 320, 820 and 1440px and writes
`reports/designs/<TICKET>/<screen>.<state>.<width>.png`, which git ignores. A run fails if:

- a page logs an error, or the fonts do not load;
- the page scrolls sideways;
- a button, field or link is under 48px either way;
- a dialog is hidden, does not fit the window or has less than 8px at either side;
- an element or a line of text in a dialog reaches outside the box that holds it. A dialog that scrolls fails
  this too, so a mockup that needs one has to teach the check first.

The preview app is in `tools/design-preview/`. CI does not run this yet.

## Layout

`tests/rules/designs-layout.test.ts` holds this (APP-1 in `RULES.md`), so `pnpm test` fails on anything else.

```
designs/
  README.md
  cremilo.pen
  design-system/<TICKET>/   components
  flows/<TICKET>/           screens
```

- A ticket folder is named by its ticket ID, such as `CRE-71`, and has no folders inside it.
- A mockup is `<screen>.<state>.tsx` in kebab case, such as `rate-form.saving.tsx`. A state is not `test` or
  `spec`, which would make it a test file. In `design-system/`, a component may also be `PascalCase.tsx`.
- Styles are CSS Modules (`.module.css`). Nothing else goes in a ticket folder.

## Rules for a mockup

- **States.** Say what is loading, failing or empty, not just "error" or "empty". Data-driven views also get an
  empty state.
- **Widths.** Every state works at 320, 820 and 1440px.
- **Tokens only.** Use the variables in `app/globals.css`, never hex values. No inline styles.
- **Copy** matches the screen it extends (Config is in Spanish, voseo).
- **Rubric.** `DESIGN.md` at the repo root decides what passes. Never edit it by hand.

## The Pen.dev file (reference)

`cremilo.pen` started as a copy of Dedun's file: Dedun's screens were removed and its variables replaced with
Cremilo's tokens. It has two wrappers, `Flows` with one group per screen ticket and `Design System` with one group
per component ticket, named by ticket ID. The folders above mirror them.

`DESIGN.md`, `CLAUDE.md` and `.claude/skills/design-agent.md` still describe Stitch. Where they name the design tool,
this file replaces them until Stitch is removed.
