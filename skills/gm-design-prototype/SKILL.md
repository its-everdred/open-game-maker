---
name: gm-design-prototype
description: Use on a ticket labelled phase:prototype, the second step of gm-design-loop, and whenever a UI or game design is made or changed in Claude Design. Build about ten variations of the approved mock on a Claude Design canvas, in context, and export the complete design source for the implement step.
---

# Prototype (`phase:prototype`, effort medium)

Follow `gm-design-loop` for every turn; this skill adds only what the prototype step does.

- **Tool:** always Claude on a Claude Design canvas (`model:claude`). Fleet workers have no Claude Design tool yet, so
  the Executor takes this step in its own session; a worker without the tool records that prerequisite, continues only
  independent work, and never substitutes a screenshot for the design.
- **Deliver:** about ten variations of the approved mock in one round, in context: the real screen or scene rebuilt
  from the real assets and shared components, sound on its event, a playable greybox slice where it is gameplay. Vary a
  meaningful axis (palette, frame weight, density); show each phone-first still or clip beside the approved mock with
  its decision caption, all in one non-blocking Command. For UI, use the web-design skills mapped to the visual lane
  (Impeccable) together with the game's art direction.
- **Never:** polishing, or drifting from the approved mock. Extend the approved design and its shared components and
  keep the existing product's approved layout and flow.
- **Export the source** before the step ends, and again after every later canvas change in the same turn, so the export
  always matches the newest revision (Kevin, 2026-11-29: "always export claude design updates to the prototype
  folder"). Put it in `prototypes/<name>/` in core or `games/<slug>/design/<name>/` in open-games, with the assets and
  licence notes needed to run it, and record the source artifact and revision. For a large artifact use `design-import`
  if available, else an authenticated Claude CLI session with the design MCP that writes the artifact straight to a
  workspace file (check type, size and SHA-256, then read it in bounded chunks). No secrets, restricted assets or
  download links; if the export or its rights are unavailable, record what is missing.
- **Record each review:** artifact and revision, reviewer, blocking or non-blocking (the ticket's stop rule decides),
  and the decision or outstanding feedback, carried forward on the same ticket.
