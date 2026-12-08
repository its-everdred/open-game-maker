# Per-request review choice: brief for the Claude Design pass (#2159)

Input for the Executor's Claude Design pass on the approved OGM Glass canvas. Nothing here is built.
The engine behaviour comes from aiur's design note
([aiur#8762](https://github.com/aiur-team/aiur/issues/8762),
`docs/plans/2026-12-08-001-per-request-review-choice-design.md` in aiur, merged in aiur#8778).

## What the engine gives OGM

- One field, chosen when a request starts: `review: stages` (default) or `review: final`.
- `stages`: the creator reviews the mock, the prototype and the result, with one card per gate.
- `final`: the creator reviews only the result. The Executor reviews the mock and prototype, and the final card links
  each earlier artifact with the Executor's verdict and reason.
- The workflow instance carries `review` and the reviewer of each gate (`requester` or `agent`), so OGM reads it and
  never derives it.
- The creator can switch to `stages` at any time for gates not yet completed; stages already approved stay approved.
  Only the creator can switch to `final` (later, after aiur's actor check).
- If the field is left out, the mode is `stages`, so leaving it out never reduces review.
- `final` is separate from review intensity (#1393, #2158). Intensity decides how often agents ask anything. This choice
  decides who judges stage gates. An account default from #2158 may preset the choice.

## Where the choice appears (existing artboards only, no new screens)

| Surface | Artboard | Where the control sits |
|---|---|---|
| Game chat request | AgentChat | In the `composer pane`, beside Attach, Dictate and Talk live |
| New Game | NewGameChat | At the end of the interview, before the build starts |
| Ticket in flight | TicketChat | Shows the current mode and lets the creator switch to `stages` |

## Per-mode preview to design

Show what the creator will review and what the agent will do, as stage pictograms (mock, prototype, result), not
sentences. The creator's gates are marked as theirs and agent-reviewed gates are marked differently. Use shape or
opacity, not a second colour (preference `context-accent-colour`).

| | `stages` | `final` |
|---|---|---|
| Before starting | Mock, prototype and result all marked yours | Only the result is marked yours; mock and prototype are marked agent |
| Reviews list | One card per gate | One card at the end |
| Final review card | Result and its evidence | Result, plus each earlier artifact with the agent's verdict |

## Constraints for the canvas

- Match OGM Glass (`prototypes/ogm-glass/`, `docs/design/ogm-glass/`), use one accent per context, and add no helper
  text. Put the words in `aria-label`.
- The control is not a step-count slider (#1393's slider was not taken forward). The ticket leaves the control's form
  open, so about ten variations should cover the form: toggle, two icon chips, a pictogram strip that is also the
  control, and a long-press option on Send.
- Keep the full design workflow (`stages`) as the default and keep it one tap away.

## After the pass

Export to `prototypes/ogm-glass/`, then post one review card for Kevin with the variations. Build tickets follow his pick.
The OGM build waits on aiur's engine ticket 1 (`review` at start), which is filed after aiur#8761 merges.
