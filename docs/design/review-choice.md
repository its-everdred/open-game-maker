# Per-request workflow choice (#2159)

Use the [approved round 2 design](https://claude.ai/artifact/6Nzcdw1BwVajqb8tCJ311c) and the follow-up notes in
[#2159](https://github.com/its-everdred/open-game-maker/issues/2159).

## Workflow picker

- The agent sizes each request. A quick fix goes straight to implementation. A larger change goes through mock,
  prototype and implementation. Usage (#2158) keeps model and effort defaults.
- Place an icon-only button between the agent chat thread and composer. Use a sparkle for Quick fix and stepped bars
  for Full workflow. Give the button an `aria-label`. Tapping it opens the diagram with a Quick fix / Full workflow
  toggle and shows what the creator reviews and what the agent does.
- Changing the workflow posts the choice in chat. The agent updates its tickets and plan, then replies in the thread.
- Show the creator with a human player icon and the agent with a robot. Stagger the review eyes between or after the
  steps they review. Draw a line from each eye through the agent's track to show that review gates the next step.
  Centre icons in circle buttons through the shared UI library.

## Review gates within a workflow

The aiur `review` field assigns gate reviewers while the selected workflow retains its stage sequence.
[aiur's review-mode design](https://github.com/aiur-team/aiur/issues/8762)

- At workflow start, `review` defaults to `stages` and can be set to `final`.
- In the `request-ladder` workflow, `stages` has the creator review the mock, prototype and result with one card per gate.
- With `final`, the Executor reviews the earlier product gates and the creator reviews the result. The result card links
  each earlier artifact with the Executor's verdict and reason. Spend, security and external publication gates stay with
  the creator in both modes.
- The workflow instance carries `review` and the reviewer of each gate (`requester` or `agent`), so OGM reads it and
  never derives it.
- Once aiur supports changing review mid-flight, switching to `stages` applies to gates that have yet to complete.
  Switching to `final` requires an aiur actor check that confirms the requester made the change.

## Existing artboards

| Surface | Artboard | Where the control sits |
|---|---|---|
| Game chat request | AgentChat | Between the chat thread and composer |
| New Game | NewGameChat | At the end of the interview, before the build starts |
| Ticket in flight | TicketChat | Shows the current review mode. Offer switching to `stages` when aiur supports it. |

## Product gate preview

Show mock, prototype and result as pictograms. Use shape or opacity to distinguish creator gates from agent gates
within the single context accent (`context-accent-colour`). Match the OGM Glass canvas in `prototypes/ogm-glass/`
and `docs/design/ogm-glass/`.

| | `stages` | `final` |
|---|---|---|
| Before starting | Mock, prototype and result all marked yours | Only the result is marked yours; mock and prototype are marked agent |
| Reviews list | One card per gate | One card at the end |
| Final review card | Result and its evidence | Result and its evidence, plus earlier artifacts with the Executor's verdicts and reasons |

## Build dependency

The ticket holds the OGM build for workflow discovery (`GET /api/v1/workflows`) and `workflow_id` on ticket creation.
The current aiur API documents discovery via `GET /api/v1/workflows/types` and starting an instance for an existing
ticket via `POST /api/v1/workflows/instances`.
[aiur Workflows API](https://github.com/aiur-team/aiur/blob/main/website/docs-app/concepts/workflows.md#run-stages-through-the-api)
