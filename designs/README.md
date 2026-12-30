# Designs

The design agent works in a single Pencil (pen.dev) file, `cremilo.pen`, in this folder.
It started as a copy of Dedun's file: Dedun's screens were removed and its variables replaced with Cremilo's tokens.

## Rules

- **One file.** Every screen and component lives in `cremilo.pen`. Never create per-ticket files.
- **Open it first.** If the active document is not `cremilo.pen`, stop.
- **Two wrappers.** `Flows` holds one group per screen ticket, `Design System` one group per component ticket.
- **Group names** are the ticket ID, such as `[CRE-71]`. Keep 24px inside a group and 96px between groups.
- **Frame names** are `[CRE-71] {Screen} — {what is happening} — {width}px`. Say what is loading, failing or empty,
  not just "Error" or "Empty".
- **Widths.** Every state is drawn at 320, 820 and 1440px. Data-driven views also get an empty state.
- **Tokens only.** Use the file's variables, never hex values. Their names match `app/globals.css`.
- **Copy** matches the screen it extends (Config is in Spanish, voseo).
- **Rubric.** `DESIGN.md` at the repo root decides what passes. Never edit it by hand.
- **Check before sharing.** No clipped content and no overlapping groups.
- **Commit** `cremilo.pen` only after the design is approved. Save in Pencil first: autosave can lag.

`DESIGN.md`, `CLAUDE.md` and `.claude/skills/design-agent.md` still describe Stitch. Where they name the design tool,
this file replaces them until Stitch is removed.
