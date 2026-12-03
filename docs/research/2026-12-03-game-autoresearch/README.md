# Game Autoresearch: what OGM takes

Source: [gameautoresearch/gameautoresearch.github.io, `.agents/skills/game-autoresearch`](https://github.com/gameautoresearch/gameautoresearch.github.io/tree/main/.agents/skills/game-autoresearch) (MIT). It is a skill for turning a game into a fast RL environment: a decompile or wrap step, a Rust simulator, a real-asset replay viewer, PPO on Modal GPUs, and a budgeted research loop. Kevin asked on 2026-12-03 what is worth taking.

## Taken

| Idea | Where it lives now |
|---|---|
| **Ratchet + simplicity criterion:** keep a change when the metric improves, or when it deletes complexity with the metric neutral; revert regressions. One written hypothesis per experiment. | Simplify initiative experiments (shared-core, Gas City trial). Rule added to `.claude/skills/gm/SKILL.md`. |
| **Check long jobs early:** read live logs at minute 5–15 and cancel a broken run then, not at the end. | `.claude/skills/gm/SKILL.md` (publishes, renders, CI, bumps: a publish is ~45 min). |
| **Deterministic replays:** a compact replay (seed + input/command log + sparse keyframes + events) played back headlessly. QA play checks and bug reports replay the exact session instead of tapping a live build, and a viewer renders it with the game's own assets, never placeholders. | Core ticket (behind Monday). It extends the closed playtest gate #866. |
| **Scripted bot players** per mode, so every mode is played by a bot on every game PR. Bots are deterministic given visible state; anchor bot-vs-bot results against fixed baselines so self-play doesn't hide collapse. | Same core ticket, second part. |
| **Assess before rewriting:** benchmark what exists before porting it. | Already Kevin's incremental-rewrite rule (memory rewrite-direction-incremental). |

## Not taken
- Modal / L40S / H100 GPU training and the budget ledger: these need spend, and Kevin's rule is no spend. Aiur's Energy and usage already cover budgets.
- Decompiling commercial games into simulators: not our product, and an IP risk.
- PPO, behavioural cloning and Elo tournaments: useful only if a game ships trained AI opponents. Revisit if Kevin asks for one (Blobs CPU difficulty is a candidate).
