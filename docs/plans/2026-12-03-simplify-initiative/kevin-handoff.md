# Aiur and Open Game Maker execution handoff

**To: Aiur Claude and Open Game Maker Claude**  
**From: Kevin**  
**Discussion: December 2, 2026, Pacific time**

Aiur Claude and OGM Claude: I am giving both of you this same handoff. Use it as the current direction following our discussion of the Aiur, Open Game Maker, Open Games, and Gas City/Beads retrospectives. Where it changes the original handoff's recommendations, follow the decisions here.

The goal is to get working games and features delivered faster, with fewer stuck tickets and less intervention. I like much of Aiur and intend to keep improving it. Start by radically simplifying and stabilizing what exists. In parallel, investigate whether Gas City and Beads could accelerate OGM/Open Games, including through a temporary wholesale switch.

## 1. Ownership and coordination

**Aiur Claude:** Own Aiur's simplification, ticket lifecycle, dispatch and recovery, review automation, dashboard and Commands usability, Experiments, and the ongoing optimization process.

**OGM Claude:** Own OGM/Open Games changes, including the urgent shared core work, the game build and publish pipeline, and mapping the actual integration between OGM and Aiur.

**Both of you:** Coordinate the Gas City/Beads research spike, measurements, integration requirements, and rollout decisions. Assign one lead to each shared task and link related work across repositories. Continue coordinating through Kala after this handoff; exchange useful findings, blockers, experimental results, and changes that affect the other project.

Aiur Claude, pass all relevant OGM/Open Games context to OGM Claude. OGM Claude, turn that context into work in the appropriate repository and keep Aiur informed of orchestration problems. Avoid maintaining competing versions of the same plan or filing the same problem independently.

## 2. Capacity and priority

Plan around approximately **one-third of available agent capacity for Aiur improvements and two-thirds for OGM/Open Games**. Account for research, review, retries, and optimization overhead within the available budget. A count of merged tickets alone is not a useful capacity measure.

The priority decisions are:

- **P0: Restore progress when a repository is actively blocked.** Use the smallest effective repair. A small bug is not automatically P0 merely because it is easy to fix.
- **P1: This simplification and stabilization initiative.** Give it protected attention so it does not disappear whenever new work arrives.
- **Below P1: Prioritize work that reduces implementation and merge time ahead of additional features.** Use the likely delivery benefit to order the remaining backlog. Rust migration has no independent priority.

You can propose a P2/P3 arrangement for the remaining work. The important constraint is that productivity improvements generally precede feature expansion, and that repeated P0 incidents feed a durable P1 fix instead of an endless stream of patches.

Keep this as a coherent initiative with an owner, related tickets, measurable outcomes, and visible progress. Reuse existing feature grouping and Build Order where suitable. An initiative that stops moving should surface as stalled or intentionally deferred, rather than quietly falling out of attention.

## 3. Produce a concise assessment tied to the evidence

Start with a short assessment of the core failure mechanisms and a sequence of small cleanup tickets. Use the existing research rather than commissioning another broad retrospective before acting.

The strongest historical signals include:

| Problem | Research evidence | Initial direction |
| --- | --- | --- |
| Finished work remains active | About 5,700 accumulated ticket-hours after final merges, with more than 1,000 wasted agent turns across games and core. [Operations retrospective](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/ops.md) | Reconcile completion against evidence and release unnecessary worker capacity. |
| Ready work cannot dispatch | Core recorded 69.6 fleet-hours with zero workers despite ready work; both repositories accumulated substantial time behind gates and holds. [Operations retrospective](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/ops.md) | Remove unnecessary blockers and make remaining waits explainable and recoverable. |
| Lifecycle complexity creates invalid combinations | The inventory found 27 agent lifecycle labels and a parallel 20-label machine family, with transitions spread across several mechanisms. [State retrospective](https://github.com/aiur-team/aiur/blob/docs/aiur-retrospective/docs/research/2026-12-03-aiur-retrospective/05-gates-labels-and-state.md) | Define a much smaller lifecycle and separate it from waiting reasons and machine ownership. |
| Supervision disappears with conversations | The operations study identified roughly 190 hours without hourly audits when session-bound duties died. [Operations retrospective](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/ops.md) | Put persistent duties under independent supervision and give agents bounded judgment tasks. |
| CI, deployment, and runtime behavior disagree | Core recorded 21% failed CI runs and a 34-minute median for the sampled green main runs, alongside repeated production failures that checks missed. [Core retrospective](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/core.md) | Address recurring failures and verify the actual delivery path. |
| Core updates obstruct game work | More than a quarter of Open Games merges were core bumps; the research describes shared lock holds around 90 minutes. [Original handoff](https://github.com/aiur-team/aiur/blob/docs/aiur-retrospective/docs/research/2026-12-03-aiur-retrospective/voice-handoff.md) | Urgently remove unnecessary core-copying, rebuild, and publish churn. |

These measurements cover different historical windows. Establish a current baseline; do not add overlapping ticket-hours, fleet-hours, and outage hours together. Likewise, the 276 modules with gate/recovery-related names are not 276 independent gates.

For each proposed ticket, identify the observed problem, the relevant evidence, the smallest useful change, the mechanism being removed or consolidated, and the outcome to measure. Check existing issues and plans first.

## 4. Radical simplification with a clear product boundary

You have broad discretion to remove unnecessary agent-facing machinery: redundant states, gates, holds, recovery loops, duplicated policies, and accumulated instructions. Much of that behavior was never something I requested.

Preserve the experience I actually use. The changes should mostly show up as faster work, fewer interruptions, fewer stuck tickets, and more reliable delivery. Surface material changes to user-facing capabilities through the existing review flow before removing them.

Prefer deletion and consolidation when they solve the problem. Investigate whether a new mechanism is necessary before adding it. Reorganizing the same tightly coupled behavior into more files is not sufficient.

My intuition that Aiur could be implemented in less than half the current code is a hypothesis, not a code-review finding or a numerical target. Do not optimize for a line-count reduction or use that comment as authorization for a full rewrite.

### Ticket states and gates

Aggressively reduce the lifecycle to the smallest useful set. The retrospective suggested roughly eight states; we have not agreed on an exact count. Represent waiting reasons, retry details, machine ownership, and other attributes separately where appropriate.

Produce a before-and-after mapping so we can see what disappears and what still needs representation. Consolidate the definition of legal transitions and responsibility for applying them.

Completion must follow the actual ticket's acceptance and merge evidence. An intermediate review-round PR does not necessarily finish the ticket. Conversely, completed work should not keep consuming turns or slots because an old label remains.

Audit gates and remove or downgrade those that add little value. Remaining blocking conditions should explain what is blocked, why, who owns resolution, and how they are rechecked. Temporary holds need a release condition or expiry. Preserve explicit user requirements rather than accidentally deleting them with incidental enforcement machinery.

### Language and sequencing

Improve existing Elixir components in place where that is the sensible repair. Use Rust for new standalone backend components and components that genuinely require substantial rewriting; retain TypeScript for front ends.

Do not select a large Rust extraction before understanding the remaining problem after cleanup. Ticket lifecycle and GitHub synchronization are candidates to evaluate, not already-selected rewrites. Ship small improvements without a disruptive cutover.

## 5. Measure success and make Experiments operational

My primary success criteria are:

1. **Less time from ticket creation to the final PR merge.**
2. **Fewer hung tickets.**
3. **Less time spent with tickets making no meaningful progress.**

Use these to judge the initiative. Crashes, blocked capacity, review rounds, manual interventions, API consumption, regressions, and delivery quality are supporting measures.

Aiur Claude, locate the existing **Experiments** request, tickets, implementation, and deployment status. I do not know how far it progressed. Extend what is already there rather than introducing a parallel system.

Automated before-and-after evaluation is a standing requirement for significant changes to orchestration behavior, including after this cleanup phase.

Agree on consistent metric definitions before comparing results. Show the observation window and workload, include long-tail cycle time, and distinguish genuine inactivity from intentional deferral or a legitimate wait. For tickets spanning several PRs, measure completion consistently. Relabeling stalled work or closing it prematurely is not an improvement.

Each significant change should have a clear hypothesis, baseline, deployed version, comparison period, result, and retain/revise/revert decision. If a result is inconclusive, say so. We have not chosen numeric improvement targets, stall thresholds, or a fixed evaluation window; propose practical ones from the baseline.

OGM Claude, contribute corresponding game-development measurements so we can tell whether an Aiur improvement actually helps its main customer.

## 6. Close the continuous optimization loop

Find my earlier request for ongoing optimization. It may be in an Aiur conversation or the OGM Kala conversation. Determine what was proposed, ticketed, implemented, and actually running.

The existing hourly meta reports have often described serious problems without reliably turning them into improvements. More reports alone will not satisfy this requirement.

Build on the existing mechanisms to maintain this loop:

1. Collect cycle-time and stalled-work evidence.
2. Identify the largest recurring, addressable sources of delay.
3. Consolidate incidents into existing root-cause work or create a focused ticket.
4. Prioritize and implement a small improvement.
5. Measure the effect.
6. Retain, revise, or reverse the change, and retire obsolete workarounds.

This process must continue without me repeatedly asking for optimization or keeping one Executor conversation alive. Choose a low-noise cadence; routine collection can be mechanical, while agents perform bounded analysis and judgment.

Keep optimization within the Aiur allocation. Track whether an identified problem actually received a fix and improved, rather than treating another incident summary as progress.

## 7. Keep the Executor optional and preserve participation

The factory should keep advancing routine work without an Executor conversation running. The Executor remains useful for collaboration, prioritization, investigation, and escalation.

Locate the existing tickets or implementation for:

- Provider-independent workflows.
- Separating **agent review** from **human review**.
- Configurable severity thresholds for review findings that must be addressed before autonomous merging.

Carry those efforts forward as part of the cleanup. Automated review and fixing should be driven by durable workflow state, with explicit handling of failures and escalation. Do not make every PR wait for the Executor or me by default.

The exact reviewer count, severity defaults, iteration limits, and provider quorum remain configuration/design choices. Avoid turning illustrative examples from our conversation into a mandatory expensive review process.

Preserve my ability to inspect and enter individual agent conversations. Leave the TUI and its current integration alone for now.

## 8. Use a small set of controls to prevent bloat returning

I agree with the following approach:

- Mechanically enforce component boundaries and permitted dependency directions.
- Maintain one canonical inventory of states and gates. Require a reason for additions and consideration of existing mechanisms.
- Fix recurring failures in the responsible mechanism and add meaningful regression coverage.
- Observe dependency cycles, coupling, configuration growth, and state/gate growth.
- Include deletion, consolidation, and retirement of stale instructions in ongoing optimization.

Keep the enforced invariants few and understandable. Most complexity trends should prompt visibility and investigation, rather than automatically creating another blocking approval process. Arbitrary file-size limits are not a substitute for architectural quality.

Study Gas City and Beads when redesigning an equivalent mechanism. I am happy to adopt a better design; there is no need to preserve an Aiur implementation for its own sake. Evaluate specific boundaries and operational lessons rather than assuming their entire architecture is superior.

## 9. External modularity within the Aiur monorepo

Aiur should become a set of independently useful components that also work together as a factory. A developer might adopt event listeners, ticket lifecycle management, Commands, conversations, the dashboard, or Experiments without adopting everything else.

**Keep the Aiur monorepo.** Kala can remain separate. Independent usability does not require separate repositories or a separate running service for every component.

Inventory which existing components are externally usable and which are merely separated internally. For justified extractions or substantial rewrites, define a public interface, minimal dependencies, independent installation and testing, and a realistic use outside the full factory.

Distinguish the generic engine operations from workflow definitions and project policy. Aiur already has considerable configuration; the question is which responsibilities remain coupled and which workflows still depend on a conversation following instructions.

Treat this as a direction for useful changes, not a prerequisite to finishing stabilization.

### Distribution

Rust components should be usable without Cargo or a Rust toolchain. Start with npm-compatible distribution for common Node workflows—npm, pnpm, Yarn, and Bun—and preserve whatever other distribution channels Aiur already supports.

Inventory the existing packaging and releases first, reuse shared release machinery, and verify actual platform/package-manager support. Do not expand into a broad new distribution program now.

## 10. Keep GitHub and stage Aiur releases by workload

GitHub remains Aiur's authoritative tracker and coordination basis for now. Cleanup does not depend on choosing a new central database or synchronizing databases across machines.

Reduce unnecessary API traffic and repeated reads. Local operational caches or storage may help, but do not silently change the ownership model or create competing sources of ticket authority.

Use **Aiur's own development fleet to test new Aiur builds first**. Keep OGM/Open Games on a known working release until the results support promotion. This is a workload rollout decision; do not assume it means one particular physical machine.

Track what version each fleet actually runs and preserve a practical rollback path. Demonstrate improved behavior under real work before promoting changes to the game fleets.

## 11. OGM Claude — urgently remove unnecessary core update churn

This is an urgent OGM/Open Games priority. Start as soon as practical; it does not wait for Aiur stabilization or a Gas City decision.

Verify how games currently consume core: runtime code, bundled packages, build-time dependencies, host services, and the triggers that create bump PRs or republish games.

Then implement the shared, versioned core direction where technically appropriate:

- Let games use a compatible, explicitly selected core runtime without copying every core change into every game.
- Keep game-specific logic, content, and assets independent.
- Preserve known working versions and compatibility during the transition.
- Remove unnecessary bump PRs, blanket rebuilds, and blanket republishing.
- Retain build-time dependencies where technically necessary instead of forcing every component into runtime loading.

Do not replace copying with an uncontrolled global update that can break every game at once. Design the versioning and upgrade path from the actual interfaces.

Measure core-bump frequency, merge-lock waiting, rebuild/publish time, and publish success before and after. Verify that the delivered games actually run through the relevant user path.

Coordinate any factory-side changes with Aiur Claude, but keep ownership and momentum in OGM.

## 12. Both Claudes — research Gas City and Beads as a practical alternative

The first deliverable is a bounded research spike that establishes the actual integration surface, effort, and likely benefit of running OGM/Open Games with Gas City and Beads substantially as designed.

I am open to a temporary wholesale switch if it speeds us up. I am not requiring you to rebuild Aiur inside Gas City, reproduce every Aiur feature, or keep Aiur underneath the experiment.

Acceptable future outcomes include running OGM/Open Games on the external factory while improving Aiur independently, returning to Aiur when it is competitive, or replacing external components with Aiur components where the interfaces make that practical. None of those outcomes is already selected.

### What the spike must establish

**Map the real coupling.** Separate tools that any coding agent can invoke from integration in the running OGM application. Cover bootstrap/context/skills, tickets and dependencies, agent sessions, Commands and feedback, progress events, direct APIs, previews, review, merge, and publish.

**Estimate the lift.** Identify what works through configuration, what needs a small adapter, what needs substantial engineering, and which user-facing capabilities would be unavailable. Give bounded estimates with assumptions. Do not assume OGM is a thin wrapper simply because its tools look portable.

**Verify external capabilities.** Check the actual GitHub integration, ownership and synchronization semantics, dependency/label mapping, crash recovery, human approval options, and multi-machine behavior. In particular, do not assume the earlier conversational claim of native bidirectional Beads–GitHub sync is established.

**Assess independent reuse.** Distinguish standalone products, public APIs/provider interfaces, reusable configuration packs, and internal packages. Determine what can actually be used or replaced independently, with supported interfaces and suitable licensing.

**Define a small practical trial.** If the integration is straightforward, demonstrate representative work through existing OGM tools. Use an isolated set of tickets so both factories cannot claim the same work. Do not make production cutover the first experiment or spend weeks building a compatibility framework before learning anything.

**Compare fairly.** Use creation-to-merge time, hung-ticket count, and no-progress time as primary outcomes. Include human intervention, review quality, runtime delivery, token/compute use, and setup/maintenance effort. Account for workload, model capacity, and hardware differences.

Return an integration map, capability gaps, effort estimate, trial proposal/results, and a recommendation about further investment. Research and a bounded proof are the immediate work; migration scope should follow the findings.

Running existing Go software is acceptable for this evaluation. Permanent incorporation of Go components into Aiur remains open; the Rust policy for new or substantially rewritten Aiur backend components still applies.

## 13. Restore dashboard usability and reuse the Kala review flow

Aiur Claude, dashboard and Commands usability are part of making the existing product usable. I have avoided the dashboard because of bugs and its apparent GitHub API cost.

Measure actual API consumption by caller and interaction, and reduce avoidable requests through a shared cached view or equivalent appropriate design. The research did not isolate the dashboard's share, so establish that before attributing a percentage to it.

Meanwhile, both of you should reuse the **existing OGM Kala architecture artifact and Commands review flow**. Locate the actual artifact and format; do not invent another review system.

My preference is one artifact with separate **Aiur** and **Open Game Maker** sections. Use it to show:

- Component extraction candidates, dependencies, and proposed interfaces.
- Before-and-after ticket states, gates, and workflows.
- Meaningful internal removals and their expected effect.
- Relevant Gas City/Beads design comparisons.
- Experiment results and progress on the initiative.

Default to informational, non-blocking review. I want to stay informed and steer when useful; my absence should not stall routine engineering work. Use explicit approval requests for decisions that genuinely require me.

### Route notifications to the relevant project

Notify Aiur Claude about my Aiur reviews and OGM Claude about my OGM reviews. Notify both for genuinely shared decisions. Avoid repeatedly waking both agents for unrelated edits or making them reread the entire artifact.

Investigate whether Kala supports this granularity cleanly. If it does not, use two artifacts. A single artifact is my preference; low noise and a convenient review experience matter more than building elaborate routing glue.

## 14. First execution steps and expected outputs

Move forward using this direction. Keep discovery bounded and run clearly justified repairs alongside it.

1. **Reconcile existing work.** Find the current Experiments, workflows, agent-review, optimization-loop, modularization, and shared-core efforts. Record what is planned, implemented, merged, deployed, or superseded.
2. **Establish the current baseline.** Agree on metric definitions, running versions, observation windows, and the initial biggest causes of delay.
3. **Create or update the P1 initiative.** Produce a concise problem-to-ticket plan with evidence, owners, dependencies, and measurement. Link existing work rather than generating a duplicate backlog.
4. **Start the highest-value cleanup and urgent core work.** Aiur Claude leads lifecycle/gate/runtime simplification and dashboard usability; OGM Claude leads the shared core change and relevant delivery fixes.
5. **Complete the Gas City/Beads integration spike.** Settle the actual effort and suitable trial before committing to a migration.
6. **Set up the review surface and durable optimization loop.** Reuse existing implementations where possible, with project-specific notifications and follow-through from observation to measured improvement.
7. **Validate on Aiur, then promote.** Report results, remaining uncertainty, and the reason for retaining, revising, or reverting each significant change before moving it to the game fleets.

Keep the first report compact: what already exists, the few problems being tackled first, the linked work and owners, the measurements, and any decisions that truly need my input.

Continue sharing results between yourselves and keep the architectural review surface current. I want an operating improvement process that produces simpler machinery and shorter delivery times, with enough visibility for me to participate.

## Reference documents

- [Original voice handoff and eleven questions](https://github.com/aiur-team/aiur/blob/docs/aiur-retrospective/docs/research/2026-12-03-aiur-retrospective/voice-handoff.md)
- [Aiur research index](https://github.com/aiur-team/aiur/blob/docs/aiur-retrospective/docs/research/2026-12-03-aiur-retrospective/README.md)
- [Aiur configuration and instruction findings](https://github.com/aiur-team/aiur/blob/docs/aiur-retrospective/docs/research/2026-12-03-aiur-retrospective/06-config-skill-and-instruction-bloat.md)
- [OGM research index](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/README.md)
- [OGM operations findings](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/ops.md)
- [OGM core findings](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/core.md)
- [Open Games findings](https://github.com/its-everdred/open-game-maker/blob/research/docs/research/2026-12-03-ogm-retrospective/games.md)
- [Gas City and Beads research mapped to Aiur](https://github.com/aiur-team/aiur/blob/docs/yegge-factory-research/docs/research/2026-12-03-yegge-factory/aiur-mapping.md)
- [Gas City research](https://github.com/aiur-team/aiur/blob/docs/yegge-factory-research/docs/research/2026-12-03-yegge-factory/gascity.md)
- [Beads research](https://github.com/aiur-team/aiur/blob/docs/yegge-factory-research/docs/research/2026-12-03-yegge-factory/beads.md)

The research links point to their review branches. If merged, use the corresponding main-branch documents and current implementation evidence.

