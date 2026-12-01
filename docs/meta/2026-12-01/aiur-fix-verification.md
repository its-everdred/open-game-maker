# aiur fix verification on the NUC (2026-12-01, ~16:35–16:45Z)

Build: `aiur-main --version` = aiur-team/aiur c41024192 (swapped 15:38Z). Daemons: core e110d74831, games 940a3884be.
Ancestry is from `git merge-base --is-ancestor <sha> c41024192` after fetching aiur-team/aiur main.

| Fix | In c41024192? | Test | Evidence | Result |
| --- | --- | --- | --- | --- |
| #8402 be1cccdee8: free text alongside an option reaches the worker | yes | Log search since 15:38Z. No live test: only a worker-raised Command can carry this, and only Kevin answers those. | No Command answered with option + text on either daemon since the swap. The one Executor answer (dec_0e9b1748, #1419) was text only. | UNTESTED |
| #8404 f7d41469d7: Executor relays Kevin's quote on an Executor-raised Command | yes | Live, core daemon: raised test Command dec_c6934c1cf1b379fa with `aiur command request`, then `operator-relay-answer --option a --quote …` | `answered by operator, relayed by nuc-ogm-executor (accepted)`. The Command shows `Operator quote:` (the test said "not Kevin's words"). Status: decided. | PASS |
| #8406 98980e3b6b: `decisions.artifact_roots` allows media under assets-local | yes | Added `artifact_roots: [/home/orangekid/games/open-game-maker-2000/assets-local]` to both `.aiur/config` (backups `config.bak-20261201T163545Z`). No CONFIG RELOAD REJECTED. Negative control: media under `docs/` was refused. Then the same Command as above with per-option media from `assets-local/review/874-blobs/`. | Control: exit 64 `artifact_path_outside_root`. Test: `{"status":"accepted"}` dec_c6934c1cf1b379fa. Proven live on core only; the games config hot-loaded with no rejection. | PASS |
| #8328 44eee08c85: edits and comments reach running workers | yes | Live: comment on core #1450 at 16:41:10Z asking for "ack 8328". (A first try on games #1253 missed: it went to human-review 8 s before the comment.) Also found a natural case. | #1450's Codex rollout (`rollout-…01a21e62….jsonl`) got `[id=7318032682] ticket.1450.issue.commented: … Executor test of aiur #8328 …` at 16:41:55Z, in the turn that started at its 16:41:14Z dispatch. Natural case, mid-turn: #1361 turn started 16:31:22Z and got `ticket.1361.issue.commented` (CI-failed comment) at 16:34:19Z. No "ack 8328" in the workpad yet. Both test comments deleted. | PASS (delivery) |
| #8405 d81f7d1cab: `resume` works after a moot | **no** (not an ancestor) | none | Not in the running build. | UNTESTED (not deployed) |
| #8324 8a185e369: a rework reason reaches the worker's first turn | yes | Log + rollout evidence on core #1361 (Executor rework at 16:26:00Z) | `AgentChat.send issue=1361` with the reason ("PR #1718 fails CI … Related work") at 16:26:00Z. Dispatch at 16:26:36Z resumed the prior thread. The first-turn user message (16:27:13Z) has no "Executor message:" and no reason text. The turn aborted at 16:27:20Z (orchestrator crash, below). Later turns at 16:31, 16:34 and 16:36Z don't have it either. No dispatch_failed this time. | FAIL (reason never reached the worker) |

## Fleet-blocking defect found during the test (P0)

Both daemons' `Aiur.Orchestrator` crash-loop: 31 crashes on core and 7 on games since 15:38Z, every 1–3 minutes. The error is
`FunctionClauseError` in `Aiur.Orchestrator.Calls.handle_cast/2` (calls.ex:304). `overlap_reviewer/coordination.ex:58`
calls `EventDelivery.enqueue(id, %{topic: "ticket.N.work_overlap", …}, %{})` with an empty context, but the only clause
matches `%{subscribed_to: subs}`. The bug came in with #8361 and is not fixed on main. Effects:

- Turns abort: #1361 failed with `{:queue_restore_unconfirmed, :unavailable}`.
- Tickets drop to `orphaned_claim`.
- `aiur-main agents` reports "orchestrator is unavailable".

The crash does not explain the lost #1361 rework reason: no crash fell between the send (16:26:00Z) and the first turn
(16:27:13Z). A likely cause: `FirstTurnInput.attach` only adds the queued item when `opts[:reactivation]` is true and no
handoff resume is active, and this was a fresh claim out of rework that resumed the stored thread. Reported to PC-Aiur on Khala GM.

Test Command dec_c6934c1cf1b379fa was answered by the relay, so it is closed and needed no moot.
