# Native workflows as the lane process (Kevin's question, 2026-11-29)

Kevin: "does claude let devs define native Workflows? do we have any in GM? that's essentially the process i want to use and visualize in app for each lane of work". Then: "don't start yet i have thoughts", and "include this as a question for me to elaborate in the handoff. it's higher prio than aiur refactor work".

## Facts
- Claude Code has native workflows: a JavaScript script with declared phases, parallel and pipelined agents, typed hand-offs (schemas), verification stages and loops. Saved under `.claude/workflows/` they run by name with arguments; runs are resumable and write a per-agent journal.
- We have none saved in Game Maker, Open-Games or aiur. Two were run inline on 2026-11-29 (this research, and the aiur rewrite question).
- Gaps: the progress view lives in Claude Code, not the OGM app (whether the app can read the run journal is unverified); a Claude workflow drives Claude agents in one session, not aiur's Codex fleet, tickets, CI or merges.

## Options to discuss
1. aiur gets lanes as native workflows: a lane is a declared set of phases with typed hand-offs, run by aiur's fleet and drawn in the app.
2. A Claude workflow orchestrates each lane and calls aiur for worker steps.
3. Prototype one lane as a saved Claude workflow first (candidate: the UI-ask lane), then decide.

## Status
Nothing started. Kevin has thoughts to share first. Priority: above the aiur refactor work.
