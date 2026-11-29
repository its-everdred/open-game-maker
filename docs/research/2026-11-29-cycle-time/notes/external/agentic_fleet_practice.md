# Agentic fleet practice: operating autonomous coding-agent fleets and their cycle time (late 2026)

Scope note: 16 tool calls. Strongest on the Symphony orchestrator spec, published agentic-PR outcome data (AIDev-based papers, LinearB), OpenTelemetry GenAI agent spans, OpenHands stuck detection and merge-queue bisection. Weak or missing: Devin, Jules, Cursor, Codex-cloud and Factory limits, tracing-vendor features, process mining, HITL pattern literature (see Gaps).

## 1. Orchestration platforms: lifecycle states, timeouts, retries, stuck detection, concurrency

### Takeaway
The most complete public operating model is OpenAI's Symphony spec (an open issue-to-PR runner). It uses internal claim states that are kept separate from tracker states, a global concurrency cap of 10 plus per-state caps, exponential retry capped at 5 min, a 5-min no-event stall timeout that kills and retries the run, a 20-turn session cap, and a reconcile-every-poll loop against the tracker. Hosted agents (Copilot coding agent) mainly publish hard wall-clock caps and session logs, not stuck detection.

### Cited Findings
**OpenAI Symphony (primary spec, SPEC.md)** — [Symphony SPEC.md](https://raw.githubusercontent.com/openai/symphony/main/SPEC.md)
- Internal claim states: Unclaimed, Claimed, Running, RetryQueued, Released. They are separate from tracker states. Run phases: PreparingWorkspace, BuildingPrompt, LaunchingAgentProcess, InitializingSession, StreamingTurn, Finishing, ending in Succeeded / Failed / TimedOut / Stalled / CanceledByReconciliation.
- Multi-turn: after each turn the worker re-checks the tracker. If the issue is still active, it runs another turn on the same thread (continuation guidance only, not the original prompt), up to `agent.max_turns` (default 20).
- A run may end at a workflow-defined handoff state (example `Human Review`) instead of a terminal state. There is no built-in handoff key.
- Dispatch eligibility: the issue is in an active, non-terminal state, `dispatchable`, has all `tracker.required_labels`, isn't already claimed, and a slot is free. Sort order: priority 1–4, then oldest `created_at`, then identifier.
- Concurrency: `agent.max_concurrent_agents` default 10. `agent.max_concurrent_agents_by_state` gives per-state caps. `worker.max_concurrent_agents_per_host` is optional (SSH extension).
- Retry: a clean exit gets a continuation after a fixed 1000 ms. A failure waits `min(10000 * 2^(attempt-1), agent.max_retry_backoff_ms)`, capped by default at 300000 ms. A retry re-fetches the issue: gone → release the claim, terminal → clean the workspace, no free slot → requeue with `no available orchestrator slots`.
- Timeouts: `codex.read_timeout_ms` 5000. `codex.turn_timeout_ms` 3600000 is maximum *silence*, reset by each output, not a total runtime cap. **`codex.stall_timeout_ms` 300000**, measured from the last event (or `started_at`); a stalled run is killed and retried. `hooks.timeout_ms` 60000.
- Each 30 s poll (`polling.interval_ms` 30000) runs stall check → state refresh of all running issues (terminal → stop + clean; non-routable/missing → stop without cleanup; refresh failure → keep running) → validate config → fetch → sort → dispatch.
- Observability: logs carry `issue_id`/`issue_identifier`/`session_id` as key=value. Optional snapshot has running rows with `turn_count`, retry rows, token totals and `seconds_running`, and latest rate limits. Optional HTTP API: `GET /api/v1/state`, `GET /api/v1/<issue>`, `POST /api/v1/refresh`. The spec says the status surface "must not be required for correctness". Token accounting should use absolute thread totals, not deltas.
- Secondary coverage claims Symphony marks PRs with conflicts "Needs Attention" and stops retrying, and cites a "500% PR increase". These are vendor/blog claims I didn't verify against primary text — [Better Stack guide](https://betterstack.com/community/guides/ai/openai-symphony/); [MindStudio](https://www.mindstudio.ai/blog/openai-symphony-spec-linear-agent-control-plane-500-percent-pr-increase)

**GitHub Copilot coding agent** — [GitHub Docs: About coding agent](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)
- Actions-based sessions stop after 59 minutes: "This limit cannot be extended or bypassed." No timeout is stated for cloud-sandbox sessions.
- Each session covers one branch and one PR per task. Actions sessions cover one repo; cloud sandbox sessions can span repos in one org.
- No numeric concurrency cap in the docs; "multiple sessions … concurrently" is allowed — [GitHub Docs: agent management](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/agents/coding-agent/agent-management)
- Session logs show the work done and the tools used. Retention: 28 days for Actions sessions, life of account for cloud sandboxes. The docs describe no stuck-session detection. "Watch and fix" (Agent Merge) lets Copilot act on failed Actions workflows and merge conflicts.
- Spend caps: AI-credit session limits for Copilot CLI/SDK (soft limit, public preview, July 2026) — [GitHub changelog 2026-07-01](https://github.blog/changelog/2026-07-01-set-ai-credit-session-limits-in-copilot-cli-and-sdk/)

**OpenHands stuck detector** — [OpenHands SDK docs: agent stuck detector](https://docs.openhands.dev/sdk/guides/agent-stuck-detector)
- On by default; it can halt execution. Patterns: 4 identical action-observation pairs (compared by tool, content and thought, ignoring IDs and metrics); 3 identical actions that each error; 3 consecutive agent messages (monologue); a 6-step ping-pong between two actions.
- Known false positive: legitimate polling tasks get halted. An issue proposes per-pattern thresholds (e.g. 10 repeats for polling); I couldn't confirm it shipped — [OpenHands SDK issue #762](https://github.com/OpenHands/software-agent-sdk/issues/762)

### Inferences
- Two separate liveness checks are the norm: (a) a *stall* timer on time since the last event (Symphony 5 min), and (b) a *loop* detector on repeated content (OpenHands). Neither catches an agent that is busy but useless (new tokens each turn, saying "nothing left to do" or "blocked"). That needs a semantic check such as LLM-as-judge on the transcript or a progress metric (diff/commit/test delta per turn). I found no vendor docs describing one.
- Symphony makes the tracker the source of truth and reconciles every tick. Stopping a run whose ticket left the active states is how it avoids redoing completed work.
- A total turn cap (20) together with a silence timeout (1 h) bounds runaway sessions. Wall-clock caps (Copilot 59 min) are blunter and can cut off legitimate long work.

### Gaps
- No primary-doc data gathered for Devin (session states, ACU limits, "sleep"/"blocked" states), Google Jules, Cursor background agents, Factory droids, Sweep, OpenAI Codex cloud tasks (concurrency/timeouts), Claude Code headless / Agent SDK (`max_turns`, hooks), or Composio agent-orchestrator. These need targeted doc fetches.
- I found no published documentation of a platform that detects "falsely blocked" agents specifically.

## 2. Published data on agent PR outcomes: merge rates, review wait, time-to-merge

### Takeaway
On GitHub (AIDev, popular repos), agent PRs merge at about 71–77% overall, against roughly 84–85% for human PRs, with large spread by agent: Codex about 83%, Copilot about 43%. Merge times are bimodal: most merged agent PRs land within minutes with no review (self-merge of the requester's own agent work), and the rest wait hours. In industry telemetry (LinearB 2026), agentic PRs wait 5.3x longer for reviewer pickup, and only about a third merge within 30 days. In both data sources, human review *pickup* is the dominant wait.

### Cited Findings
- AIDev-pop failed-PR study: 33,596 agentic PRs, repos >100 stars. Overall merge 71.48%. Codex 82.59% (21,799 PRs), Cursor 65.22%, Claude Code 59.04%, Devin 53.76%, Copilot 43.04% — [Where Do AI Coding Agents Fail? arXiv 2601.15195](https://arxiv.org/html/2601.15195)
- Polytechnique Montréal (Mazloomzadeh, Morovati, Khomh, Jul 2026): 9,428 agentic PRs in 489 Python repos, raw merge 77.4%. Model-adjusted (GLMM): Claude 84.3%, Codex 73.5%, Cursor 63.9%, Copilot 59.6%, Devin 43.0%. Human PR merge rate per quarter 0.84–0.856. Delays are attributed to revision cycles and integration complexity, with anecdotes only (e.g. a Codex PR took about 2 weeks over several rounds; another sat about 5 weeks and was closed unmerged) — [arXiv 2607.21832](https://arxiv.org/html/2607.21832)
- Another AIDev paper (33,596 PRs) gives Codex 86.59%, Cursor 76.47%, Claude Code 58.62%, Devin 52.12%, Copilot 49.60%. Figures differ by subset and method (raw vs model-estimated) — [search summary of arXiv 2601.00477 / related](https://arxiv.org/html/2601.00477). The conflicting numbers come from different subsets.
- Russo (Aalborg, arXiv 2606.28235v2, Oct 2026), AIDev 33,596 agent PRs vs 36,102 matched human PRs: **57.7% of merged agent PRs merged within 6 minutes of creation**. 80% of merged agent PRs with no review or comment merged within 6 min. Median time to merge for merged agent PRs that *did* get review or comment: **2.2 h**. Merged ≤2 min with no review or comment: 9.6% of agent PRs vs 2.9% of human PRs. Only 39.7% of agent PRs drew any review or comment from a non-author; 24.2% got a formal review (mean 3.5 review events). Review rounds and comment volume didn't differ detectably from human repos. Merge-conflict rates were 15.4% (Copilot) to 32.3% (Codex), citing AgenticFlict — [For Coding Agents, the Repository Matters, arXiv 2606.28235](https://arxiv.org/html/2606.28235)
- Infrastructure co-modification multiplies agent-PR time-to-merge by a time ratio of 3.24 (p<0.001), AIDev v5 — [arXiv 2610.12849](https://arxiv.org/pdf/2610.12849)
- Security-related agent PRs have lower merge rates and longer review latency — [arXiv 2601.00477](https://arxiv.org/html/2601.00477v2)
- Median human PR merged in 0.4 h in one baseline; prior work found Codex PRs reviewed and merged faster than human ones — [arXiv 2604.00917](https://arxiv.org/html/2604.00917)
- **LinearB 2026 Software Engineering Benchmarks** (8.1M+ PRs, 4,800+ teams; vendor telemetry, not peer-reviewed): AI-generated PR acceptance (merged ≤30 days) is 32.7% vs 84.4% for manual. Agentic PR pickup time is 5.3x longer than unassisted. AI PRs overall "wait 4.6x longer before review but are reviewed 2x faster once picked up". The P75 pickup figures (agentic 17.6 h vs unassisted 3.4 h) and review time P75 (6.4 h vs 4.2 h) come from secondary coverage, not verified against the PDF — [LinearB report page](https://linearb.io/blog/engineering-benchmarks-report); [PDF](https://assets.linearb.io/image/upload/v1765300694/resources/LinearB_2026_Software_Engineering_Benchmarks_Report.pdf); [secondary summary](https://baeseokjae.github.io/posts/linearb-2026-engineering-benchmarks/)
- Nachuma & Zibran, MSR '26: "When AI Teammates Meet Code Review: Collaboration Signals Shaping the Integration of Agent-Authored PRs" (AIDev). I couldn't extract its numbers from the PDF — [arXiv 2602.19441](https://arxiv.org/pdf/2602.19441v1)

### Inferences
- In public OSS data, the "agent PRs are fast" result is driven by owners self-merging their own agent's PR within minutes. Once a second human has to engage, the median climbs to hours (2.2 h in AIDev; P75 pickup 17.6 h in LinearB). For a fleet with one reviewer, pickup latency is therefore the cycle-time term to attack, not agent run time.
- LinearB's "slower pickup, faster review" pattern suggests reviewers defer agent PRs (low trust, low priority) rather than finding them hard. Batching and pre-digesting them should help more than speeding up the agents.

### Gaps
- No source gives the share of agent-PR end-to-end time spent in human review versus agent run versus CI. Russo's bimodality and LinearB's pickup numbers are the nearest proxies.
- Couldn't read RQ3 time-to-merge numbers in 2607.21832 (truncated), or any figures in 2602.19441.

## 3. Failure modes and their detection and mitigation

### Takeaway
In measured data, the top reasons agent PRs fail are organisational, not code. 38% of sampled rejected agent PRs were abandoned or never reviewed, 23% were duplicates (redone or parallel work), and 17% failed CI. In-run failure modes (loops, monologues, hangs) are handled by pattern detectors and silence timers. "Claims blocked when not" has no published detector.

### Cited Findings
- Rejection taxonomy from 600 sampled rejected agentic PRs (562 classifiable): reviewer level 38% (abandoned or not reviewed, 228); PR level 31% (**duplicate PR 23%**, unwanted feature 4%, non-functional 2%, wrong task description 1%, wrong branch <1%); code level 22% (**CI/test failure 17%**, incorrect implementation 3%, incomplete 2%); agentic level 2% (misalignment with reviewer instructions 1%, licence <1%) — [arXiv 2601.15195](https://arxiv.org/html/2601.15195)
- Loop and no-op detection by repeated action-observation pairs, repeated errors, monologue and ping-pong, with fixed thresholds of 4/3/3/6 — [OpenHands stuck detector](https://docs.openhands.dev/sdk/guides/agent-stuck-detector). Fixed thresholds misfire on polling — [issue #762](https://github.com/OpenHands/software-agent-sdk/issues/762)
- Hangs: a silence-based stall timer (5 min since last event → kill + retry) plus a turn-silence timeout (1 h) and `max_turns` 20 — [Symphony SPEC](https://raw.githubusercontent.com/openai/symphony/main/SPEC.md)
- Redoing completed work: Symphony re-fetches tracker state before every retry and every tick, and stops runs whose issue went terminal or non-routable — [Symphony SPEC](https://raw.githubusercontent.com/openai/symphony/main/SPEC.md)
- Budget caps as a hang/loop backstop: Copilot's 59-min hard cap — [GitHub Docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent); AI-credit session limits — [GitHub changelog](https://github.blog/changelog/2026-07-01-set-ai-credit-session-limits-in-copilot-cli-and-sdk/)
- Secondary reports say ambiguous issues produced stalled agents and low-quality output in Symphony use — [Symphony search coverage](https://betterstack.com/community/guides/ai/openai-symphony/) (blog, unverified)

### Inferences
- A 23% duplicate-PR share points to the lack of claim/lease semantics across agents and humans. Symphony-style claims plus tracker reconciliation are the direct mitigation.
- The 38% abandoned share matches the pickup-time finding: unreviewed agent PRs age out. Any "review wait" metric should count PRs that never got reviewed, not only time-to-merge of merged PRs (survivorship bias).
- A falsely-blocked or no-op agent ("nothing to do", "blocked on X" when X is resolved) slips past silence and repetition detectors. Plausible checks: compare the claimed blocker against tracker state, flag N turns with zero diff or commit delta, and run an LLM judge over the last turns. No published source documents these as shipped features.

### Gaps
- No published measurement of how often agents falsely claim to be blocked, or how often they re-do merged work, beyond the duplicate-PR share.
- No sourced vendor implementation of LLM-as-judge transcript monitoring for stuck detection was found.

## 4. Observability: OTel GenAI conventions, tracing tools, process mining, merge queues

### Takeaway
OTel's GenAI agent conventions (now in their own repo, still all "Development") define `create_agent`, `invoke_agent` / `invoke_workflow` (INTERNAL or CLIENT), `plan` and `execute_tool` spans, with agent identity, conversation id and token usage. Merge queues (Mergify, Trunk, Graphite, Aviator) batch PRs and bisect failed batches. Mergify exposes bisection statistics, and Trunk gives bisection its own concurrency and reuses failed sub-batch results.

### Cited Findings
**OTel GenAI agent spans** — [semantic-conventions-genai: gen-ai-agent-spans.md](https://raw.githubusercontent.com/open-telemetry/semantic-conventions-genai/main/docs/gen-ai/gen-ai-agent-spans.md)
- All agent span types are in Development status (only `error.type`, `server.address` and `server.port` are Stable).
- `create_agent {gen_ai.agent.name}` is a CLIENT span. `invoke_agent` / `invoke_workflow` / `invoke_{framework_entrypoint}` is INTERNAL in-process (a separate client-invoke doc covers the remote case). `plan {agent}` is INTERNAL. `execute_tool` is defined in its own doc.
- invoke_agent attributes: `gen_ai.operation.name` (required). `gen_ai.agent.name`/`.description`, `gen_ai.conversation.id` (only when an id already exists; must not be synthesized from a trace id or UUID) and `error.type` are conditionally required. Recommended: `gen_ai.request.model`, `gen_ai.usage.input_tokens` (includes cached), `gen_ai.usage.output_tokens` (includes reasoning) and `gen_ai.response.finish_reasons`. Opt-in: input/output messages, system instructions, tool definitions.
- Set sampling-relevant attributes (agent name, operation, model) at span creation. Exception event `gen_ai.invoke_agent.exception` is logged at WARN.
- Spec moved from opentelemetry.io semconv to a dedicated GenAI repo — [opentelemetry.io moved notice](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-agent-spans)

**Merge queues**
- Mergify: each batch is seeded with the next PR to merge, so priority order is never overridden. Without speculative checks a failed batch is split in half (n=2); with speculative checks it searches wider — [Mergify batches docs](https://docs.mergify.com/merge-queue/batches); [Mergify: speculative checks and batch](https://articles.mergify.com/speculative-check-and-batch-under-the-hood/). The Batch Bisection Statistics API (Mar 2026) reports batch size at failure, number of sub-batches and bisection depth — [Mergify changelog 2026-03-12](https://docs.mergify.com/changelog/2026-03-12-batch-bisection-statistics-api/). Mergify also offers dynamic batch sizing — [Mergify blog](https://mergify.com/blog/dynamic-merge-queue-batch-size)
- Trunk: a failed batch moves to a separate bisection queue and is split and tested in isolation. Bisection can have independent concurrency (Jan 2026; by default it shares the main queue's limit and can slow it) — [Trunk changelog 2026-01-07](https://docs.trunk.io/changelog/2026-01-07-merge-queue-independent-concurrency-for-batch-bisection). Test caching reuses an already-failed result for the same PR set — [Trunk changelog 2026-01-02](https://docs.trunk.io/changelog/2026-01-02-merge-queue-test-caching-for-batch-failure-isolation.md); [Trunk batching docs](https://docs.trunk.io/merge-queue/batching)
- Graphite: stack-aware merge queue with speculative execution and bisection — [Graphite blog](https://graphite.com/blog/the-first-stack-aware-merge-queue)
- Aviator (per competitor Trunk, not neutral): closes a failed batch and requeues its PRs as two smaller batches that retest from scratch — [Trunk vs Aviator](https://www.trunk.io/trunk-vs-aviator)
- Agent-fleet merge conflicts are common: 15.4–32.3% conflict rates by agent — [arXiv 2606.28235](https://arxiv.org/html/2606.28235)

### Inferences
- For a self-hosted fleet, the useful OTel mapping is: one trace per ticket attempt, an `invoke_agent` span per turn carrying `gen_ai.conversation.id` = thread id, and `execute_tool` spans for CI, merge and publish steps. Turn-level token usage then makes "turns with tokens but no diff" queryable.
- Mergify's bisection-depth stats are a ready metric shape for a home-built batch merger: batch size at failure, sub-batches tested, depth.

### Gaps
- Not researched with sources: Langfuse, LangSmith, Arize Phoenix and Braintrust agent-tracing features; event-sourced or object-centric process mining (OCEL 2.0, PM4Py, Celonis) applied to agent runs; GitHub native merge queue batching limits; Bors. No published batch-size vs throughput numbers were found beyond mechanism descriptions.

## 5. Human-in-the-loop patterns for agents

### Takeaway
The sources gathered support only indirect conclusions: review pickup (not review effort) dominates the human cost, unreviewed agent PRs are the largest rejection class, and orchestrators model human review as a handoff state outside the agent loop (Symphony's `Human Review`). I found no primary sources specifically on async approvals, default-and-override, confidence-gated escalation or decision batching.

### Cited Findings
- Symphony treats human review as a workflow-defined handoff state where a successful run may stop. The orchestrator stops working an issue once it leaves the active states — [Symphony SPEC](https://raw.githubusercontent.com/openai/symphony/main/SPEC.md)
- AI PRs wait 4.6x (agentic 5.3x) longer for pickup but are reviewed 2x faster once picked up — [LinearB 2026 benchmarks](https://linearb.io/blog/engineering-benchmarks-report)
- 38% of sampled rejected agent PRs were abandoned or not reviewed — [arXiv 2601.15195](https://arxiv.org/html/2601.15195)
- In OSS, the dominant fast path is a merge within minutes with no review at all (57.7% of merged agent PRs in ≤6 min) — [arXiv 2606.28235](https://arxiv.org/html/2606.28235)
- Copilot coding agent: rulesets and branch protection can block it, admins can grant a bypass, and session logs "don't replace your own review" — [GitHub Docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)

### Inferences
- With pickup as the bottleneck, the levers are: cut the number of human touchpoints (default-and-override, where the agent ships its recommendation and the human can reverse it), batch decisions into one sitting, and present pre-digested evidence. Those reduce pickup events. Faster agents don't.
- The bimodal merge distribution suggests a two-lane policy (auto-merge low-risk changes on green CI; human review for risky classes such as infra and security, which the data shows take 3.24x longer and are scrutinised more). That would make the split explicit instead of accidental.

### Gaps
- No sourced material on confidence-gated escalation thresholds, approval-batching UX, or measured effects of default-and-override on cycle time. This needs targeted searches (e.g. LangGraph interrupts, Temporal human-in-the-loop, Devin/Factory approval flows, HumanLayer).
