# Flow and lead-time measurement practice for software delivery

Researched 2026-11-29. Sources fetched this session unless marked "(not fetched this session)". Vendor figures are flagged as such.

## 1. Value-stream mapping in software and the Flow Framework: stages, wait states, flow efficiency

### Takeaway
VSM splits every stage into hands-on process time and elapsed lead time, and adds a quality term (%C&A) to show rework. The Flow Framework applies the same split per work item (flow time, flow efficiency, flow load). In both, waits become visible only when "waiting" and "doing" are separate states with their own timestamps. Published flow-efficiency "norms" are practitioner estimates of roughly 15–25% (team) and single digits to low double digits (end to end), not research benchmarks.

### Cited Findings
- Martin & Osterling's VSM measures each step by three metrics: process time (PT), lead time (LT) and percent complete and accurate (%C&A). — [Karen Martin Group slides via search summary](https://www.slideshare.net/slideshow/metricsbased-process-mapping-webinar/250333755)
- PT is hands-on time "if the person performing it had all the necessary information and resources and could work uninterrupted". LT = PT + waiting/delays. %C&A is the share of input the next step can use "as is". — [Karen Martin Group, Metrics-Based Process Mapping materials](https://de.slideshare.net/KarenMartinGroup/metricsbased-process-mapping-webinar-materials)
- Activity ratio = PT / LT × 100. Rolled %C&A = the product of every step's %C&A, parallel steps included. These formulas come from a secondary slide deck attributed to Karen Martin & Associates and have not been checked against the book. — [VSM slides](https://www.slideshare.net/KarenMartinGroup/value-stream-mapping-in-nonmanufacturing-environments/70-Work_Effort_as_Defined_by)
- An illustrative Martin-group case shows rolled %C&A rising from 0% to 21% while lead time fell from 17 to 7.5 months (projected). — [Karen Martin Group slides](https://www.slideshare.net/KarenMartinGroup/vsmmbpmwhenyouoptforeach)
- Flow Framework (Kersten/Planview): flow efficiency is the percentage of time flow items (features, defects, debt, risk) are actively worked on, out of total time in the value stream. It is computed from flow time, which runs from the moment work enters the value stream. — [Planview blog, Flow Efficiency](https://blog.planview.com/flow-efficiency)
- Formula: Flow Efficiency = Active Time ÷ Total Flow Time × 100. — [DX, flow metrics](https://getdx.com/blog/flow-metrics/)
- Flow load is WIP: the number of flow items actively being worked in a value stream. Kersten: "If a flow load gets too high, flow velocity actually slows down and flow time gets longer." — [Planview blog, Flow Load](https://blog.planview.com/flow-load/); [The New Stack](https://thenewstack.io/flow-measurements-can-eliminate-bottlenecks-in-development/)
- To make waits visible on a board, split columns into "waiting" and "doing" sub-stages. Tools then compute flow efficiency from card history. — [Businessmap](https://businessmap.io/blog/how-to-measure-the-flow-efficiency-of-a-process-on-a-kanban-board)
- Practitioner claims about typical values: "Most product teams operate at 15–25% flow efficiency… 75–85% of the time, work is sitting idle", mostly waiting on approvals, dependencies or handoffs (Scrum.org). ASOS cites an "industry standard" of 15–40% as good. Actineo says team-level efficiency can reach high double digits while end-to-end organisational efficiency is "often low double digits or even single digits". — [Scrum.org](https://www.scrum.org/node/102263); [ASOS tech blog, "The many flaws of flow efficiency"](https://medium.com/asos-techblog/the-many-flaws-in-flow-efficiency-bc7845ba4c9); [Actineo](https://medium.com/actineo-consulting/flow-efficiency-the-hidden-truth-of-agile-teams-51e5b4cc165f)
- TechTarget calls flow efficiency "one of the trickiest DevOps metrics", and ASOS titles a post on its "many flaws". Both point to how hard it is to record "active" time accurately. — [TechTarget](https://www.techtarget.com/searchsoftwarequality/tip/Flow-efficiency-is-one-of-the-trickiest-DevOps-metrics); [ASOS](https://medium.com/asos-techblog/the-many-flaws-in-flow-efficiency-bc7845ba4c9)

### Inferences
- For an agent fleet, "active" time can be recorded directly: an agent turn is running or a CI job is executing. That removes the main flaw of flow efficiency for human teams, where active time is self-reported or guessed from board columns.
- %C&A maps onto rework: the share of rounds or PRs sent back by review or CI. Rolled %C&A across stages is a useful single "first-pass yield" number for a ticket's whole path.
- Flow load matters for a fleet too: more concurrent tickets than review or merge capacity raises flow time without raising throughput (Kersten's claim, consistent with Little's law).

### Gaps
- No peer-reviewed benchmark of software flow efficiency was found. The often-quoted "5–15%" figure has no primary source. Treat every number above as practitioner opinion.
- Primary texts were not read this session: Poppendieck's *Lean Software Development*, Kersten's *Project to Product* (2018), and Martin & Osterling's *Value Stream Mapping* (2013). Definitions come from secondary slides and vendor blogs.
- Flow velocity and flow distribution definitions were not fetched (the Flow Framework has five flow metrics; only three are sourced here).

## 2. DORA metrics, 2024–2025 State of DevOps findings, SPACE and DX Core 4

### Takeaway
DORA now has five metrics in two groups. Throughput: change lead time, deployment frequency, failed deployment recovery time. Instability: change fail rate, deployment rework rate. Only lead time has a defined clock: commit to production deploy. In 2024, AI adoption correlated with lower throughput (−1.5%) and lower stability (−7.2%). In 2025 (~5,000 respondents, ~90% AI use), AI correlates with higher throughput but still higher instability, and mature value-stream management amplifies AI's benefit. DORA 2025 dropped the elite/high/medium/low clusters in favour of seven team archetypes.

### Cited Findings
- Current definitions (dora.dev, updated 2026-01-05):
  - Change lead time: "The amount of time it takes for a change to go from committed to version control to deployed in production."
  - Deployment frequency: "The number of deployments over a given period or the time between deployments."
  - Failed deployment recovery time: "The time it takes to recover from a deployment that fails and requires immediate intervention."
  - Change fail rate: "The ratio of deployments that require immediate intervention following a deployment."
  - Deployment rework rate: "The ratio of deployments that are unplanned but happen as a result of an incident in production."
  - Throughput = lead time, deployment frequency and recovery time. Instability = change fail rate and rework rate. The page notes "the move from MTTR to Failed Deployment Recovery Time". — [dora.dev DORA metrics guide](https://dora.dev/guides/dora-metrics/)
- The 2024 report moved time-to-restore from stability to throughput and added rework rate as a stability metric (unplanned deployments caused by production issues, relative to total deployments). — [RedMonk on DORA 2025](https://redmonk.com/rstephens/2025/12/18/dora2025/)
- 2024: the rework question asked how many deployments in the last six months were unplanned fixes for user-facing bugs. The data showed rework rate and change failure rate are related. — [2024 DORA report PDF](https://services.google.com/fh/files/misc/2024_final_dora_report.pdf) (via search summary)
- 2024: as AI adoption rose, delivery throughput fell by an estimated 1.5% and delivery stability by an estimated 7.2%. RedMonk frames both as per a 25% increase in AI adoption, which is not stated on Google's page. AI did raise individual productivity, flow and job satisfaction. — [Google Cloud blog, 2024 DORA](https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report); [RedMonk 2024](https://redmonk.com/rstephens/2024/11/26/dora2024/)
- 2025 State of AI-assisted Software Development (InfoQ, 2025-09-29):
  - Nearly 5,000 respondents, and nearly 90% use AI.
  - AI adoption now has a positive relationship with throughput, but instability continues to rise. The "fail fast, fix fast" hypothesis did not hold.
  - More than 80% report higher productivity, and 59% see positive effects on code quality.
  - There are seven team profiles, and the DORA AI Capabilities Model has seven organisational practices.
  - "Organisations with mature value stream management see substantially greater benefits from AI on organisational performance."
  - 90% have internal platforms, and high-quality platforms correlate with slightly higher instability ("risk compensation").
  - Core conclusion: AI is an amplifier.
  - The 3% "high trust" figure comes from the Stack Overflow 2025 survey, not DORA.
  — [InfoQ](https://www.infoq.com/news/2025/09/dora-state-of-ai-in-dev-2025); [report PDF](https://services.google.com/fh/files/misc/2025_state_of_ai_assisted_software_development.pdf)
- 2025: median AI use is 2 hours a day. AI's correlations with throughput and with time spent on valuable work both reversed to positive. AI improves outcomes "at nearly every level except stability". The 2025 model reports eight measures: throughput, stability, team performance, product performance, individual effectiveness, valuable work, friction and burnout. Two archetypes named are "The Legacy Bottleneck" and "The Harmonious High Achiever". RedMonk's critique: survey-based archetypes are harder to track over time, and the priority should be managing instability. — [RedMonk on DORA 2025](https://redmonk.com/rstephens/2025/12/18/dora2025/)
- DORA's interpretation: underlying systems "have not yet evolved to safely manage AI-accelerated development". — [Google Cloud blog, 2025 DORA](https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report)
- DX Core 4 has four counterbalanced dimensions: speed, effectiveness, quality and business impact. It is said to encapsulate DORA, SPACE and DevEx.
  - Diffs per engineer is a key speed metric, used only when counterbalanced by the Developer Experience Index (DXI) and never tied to targets or rewards.
  - Failed deployment recovery time may be collected from system data or self-report.
  - Experience sampling is recommended for measuring AI time savings.
  — [DX Core 4](https://getdx.com/research/measuring-developer-productivity-with-the-dx-core-4/)
- SPACE (Forsgren, Storey, Maddila, Zimmermann, Houck, Butler; ACM Queue 2021) has five dimensions: Satisfaction and well-being, Performance, Activity, Communication and collaboration, Efficiency and flow. It advises using metrics from at least three dimensions together. — [ACM Queue, "The SPACE of Developer Productivity"](https://queue.acm.org/detail.cfm?id=3454124) (not fetched this session)

### Inferences
- DORA's lead time starts at commit, so it omits the request-to-first-commit stretch (queueing, planning, dispatch). For a fleet whose question is "request to delivered", the clock needs to start earlier (ticket created, as GitLab's lead time does) and stop later (live on prod and seen by the requester).
- The 2024–2025 AI findings match the fleet risk: generation speed rises while rework and instability rise downstream. Rework rate and change fail rate should sit beside any cycle-time SLO as guardrails, as DX Core 4 does with diffs/DXI.
- Deployment rework rate translates naturally to "deploys that were unplanned fixes" in a fleet: hotfix PRs after a merge or publish.

### Gaps
- The 2025 report PDF was not read directly, so the seven AI capabilities, the archetype names and shares, and effect sizes are missing.
- No 2026 DORA report findings were found (searches returned 2025 material only). Whether a 2026 report has been published as of late November 2026 is unconfirmed.
- The full DX Core 4 metric table is an image and was not extracted (key and secondary metrics per dimension are missing).

## 3. Instrumented stage timestamps, event schemas and stage dashboards

### Takeaway
The working pattern across Four Keys, GitLab VSA, CDEvents and OpenTelemetry has four parts:
- Normalise raw tool events into a small set of typed events (change, deployment, incident).
- Correlate them by IDs or links.
- Define each stage as start event → end event.
- Report medians over a rolling window.

OpenTelemetry's VCS and CI/CD conventions already name the PR-stage gauges (time_to_approval, time_to_merge) and the pipeline queue and run states.

### Cited Findings
- **Four Keys** (Google, archived read-only 2024-01-23):
  - Tables: `events_raw` → `changes`, `deployments` (each holding a `changes` array) and `incidents` (with a `changes` array).
  - Lead time = deployment `time_created` − change `time_created`, in minutes, as the median (PERCENTILE_CONT 0.5) over the last 3 months. Diffs ≤ 0 are dropped as automated pushes.
  - Buckets: <24 h, <1 week, <1 month, <6 months, ≥6 months.
  - Deployment frequency comes from distinct `deploy_id` per day. "Daily" means a median of ≥3 days a week with deploys.
  - Change failure rate = changes linked to an incident ÷ deployments, in bands 0–15%, 16–45% and 46–60%.
  - Time to restore = incident `time_resolved` − `time_created`, as a median. Buckets follow the 2019 State of DevOps report.
  — [Four Keys METRICS.md](https://github.com/dora-team/fourkeys/blob/main/METRICS.md)
- **GitLab Value Stream Analytics:**
  - A stage is a start event plus an end event: "Stage duration = End event time − Start event time".
  - Only items that reached the end event count. Items that loop through a stage use their final start and end timestamps.
  - Default stages:
    - Issue: created → labelled or added to a milestone.
    - Plan: → first commit.
    - Code: first commit → MR created.
    - Test: pipeline duration.
    - Review: MR created → merged.
    - Staging: merged → first production deploy.
  - Available MR events: created, first assigned, reviewer first assigned, first committed, last approved, last build started/finished, merged, first deployed to production, label added/removed.
  - All stage and lifecycle metrics are medians. Lead time = issue created → closed. Cycle time = first referenced in an MR commit → closed.
  - Blocked issues are excluded by default and can be tracked with a `workflow::blocked` label. Aggregation can lag about 10 minutes.
  — [GitLab VSA docs](https://docs.gitlab.com/user/group/value_stream_analytics/)
- **CDEvents** (CD Foundation; site documents v0.5.0, repo shows 0.6.0-draft):
  - Built on CloudEvents.
  - Context fields: `specversion`, `id`, `source`, `type`, `timestamp` (RFC 3339) are required. `schemaUri`, `chainId` (UUID v4) and `links` are optional.
  - Subject has `id` and `content`.
  - Type format: `dev.cdevents.<subject>.<predicate>.M.m.p`, e.g. `dev.cdevents.taskrun.started.0.2.0`. Custom types use `dev.cdeventsx.<tool>-<subject>.<predicate>`.
  - Links are PATH, RELATION (e.g. TRIGGER) or END, and correlate events across tools.
  - Buckets: core, source code control, CI, testing, CD, continuous operations, tickets.
  - The docs pages fetched do not mention DORA.
  — [CDEvents docs](https://cdevents.dev/docs/); [CDEvents spec](https://github.com/cdevents/spec/blob/main/spec.md)
- **OpenTelemetry CI/CD and VCS semantic conventions:**
  - `cicd.pipeline.run.duration` (histogram, s; by `cicd.pipeline.name`, `cicd.pipeline.run.state` = pending | executing | finalizing, and `cicd.pipeline.result` = success | failure | error | timeout | cancellation | skip).
  - `cicd.pipeline.run.active`, `cicd.worker.count` (available | busy | offline), `cicd.pipeline.run.errors` and `cicd.system.errors`. All are Release Candidate.
  - VCS: `vcs.change.count` and `vcs.change.duration` (by `vcs.change.state` = open | wip | closed | merged), `vcs.ref.time`, `vcs.ref.lines_delta` and `vcs.ref.revisions_delta` (ahead | behind) are Release Candidate. `vcs.change.time_to_approval` and `vcs.change.time_to_merge` are still Development.
  — [OTel CI/CD metrics semconv](https://opentelemetry.io/docs/specs/semconv/cicd/cicd-metrics/)

### Inferences
- `cicd.pipeline.run.state=pending` separates CI queue wait from CI execution. That is exactly the wait/active split that flow efficiency needs, and it applies to agent dispatch queues as well.
- A fleet event log can follow CDEvents naming without adopting the transport. Example: `ticket.created`, `change.created`, `change.reviewed`, `change.merged`, `service.deployed`. Each event would carry a `chainId` per ticket, so per-stage durations are simple start/end joins, as in GitLab VSA.
- GitLab's "final start/end" rule for looping items hides rework time. A fleet with many rework rounds should record every stage entry and exit, not only the last.
- Medians over rolling windows (Four Keys, GitLab) are the industry norm. Meta's P75 choice (section 4) shows the tail can matter more for satisfaction.

### Gaps
- The full CDEvents vocabulary per bucket (change, pipelineRun, service, incident and ticket predicates) was not enumerated from the per-stage docs.
- No published per-stage SLO examples (e.g. "review pickup < 4 h at P75") were found from DORA or OTel. Only Meta's P75 north star and vendor tier tables surfaced.
- GitHub's native value-stream or insights features were not researched.

## 4. What dominates lead time in practice: review wait, CI, queueing

### Takeaway
In human teams, review waiting dominates. LinearB's (vendor) widely cited figure is about 57% of a ~7-day commit-to-prod cycle spent in review. Google's median approval time is under 4 hours, while other large codebases report medians of 15–21 hours. Meta targets the P75 tail of time-in-review and got a 6.8% cut with automated nudges. AI-generated PRs wait 4.6–5.3× longer for pickup but are reviewed about 2× faster once picked up, and are merged far less often (32.7% vs 84.4%). Review attention, not generation, is the scarce resource.

### Cited Findings
- **Google** (Sadowski et al., ICSE-SEIP 2018, "Modern Code Review: A Case Study at Google"): median time to approval is under 4 hours (about 5 hours for large changes). Developers do about 4 reviews a week and spend about 3.2 hours a week reviewing. First response is often under 1 hour for small changes. These figures are via secondary summaries, not the PDF. — [Google Research page](https://research.google/pubs/modern-code-review-a-case-study-at-google/); [Waterloo course summary](https://plg.uwaterloo.ca/~migod/846/current/summaries/10-Youssef-GoogleCodeReview-slides.pdf); [arXiv 2412.18531](https://arxiv.org/pdf/2412.18531)
- Comparison medians cited in the literature: Google Chrome 15.7 h, Android 20.8 h, AMD 17.5 h, Bing 14.7 h (approval time). — via search summary of [arXiv 2203.05048, waiting time between acceptance and merging](https://ar5iv.arxiv.org/html/2203.05048)
- **Meta** (2022): the north-star metric is P75 Time In Review, chosen because a survey found that the slower someone's slowest 25% of diffs, the lower their satisfaction with code review. Nudgebot treats a diff as stale after 24 h without action, pings the reviewers most likely to act, and cut average time in review by 6.8% (p = 0.049) with no guardrail regressions. It was rolled out to over 30k developers. A threshold was used because "TimeInReview cannot be accurately modelled" (FSE 2022 industry paper). — [Meta engineering blog](https://engineering.fb.com/2022/11/16/culture/meta-code-review-time-improving/); [DX newsletter summary](https://newsletter.getdx.com/p/accelerating-code-reviews-with-nudges); [FSE 2022 paper](https://2022.esec-fse.org/details/fse-2022-industry/7/Understanding-Why-We-Cannot-Model-How-Long-a-Code-Review-Will-Take-An-Industrial-Cas)
- **LinearB 2026 Software Engineering Benchmarks** (vendor; 8.1M+ PRs, about 4,800 teams, 42 countries): AI PRs "wait 4.6x longer before review" but are "reviewed 2x faster" once picked up. Agentic AI PRs have a 5.3× longer pickup time than unassisted PRs. Acceptance is 32.7% for AI-generated PRs and 84.4% for manual ones. — [LinearB report page](https://linearb.io/resources/engineering-benchmarks-report)
- LinearB cycle-time figures as reported by third parties: "average engineering team has a 7-day cycle time from first commit to production. Four of those seven days — 57% — are spent in the review process". Another summary gives a median of 83 h (fast quartile 58 h, 124+ h as the red flag). The sources disagree and the official tier table was not readable. — [byteiota](https://byteiota.com/software-engineering-benchmarks-2026-ai-code-review-gap/); [baeseokjae summary](https://baeseokjae.github.io/posts/linearb-2026-engineering-benchmarks/)
- LinearB's 2026 breakdown of cycle time: coding, pickup, review and deploy (the standard LinearB stage split, named in the report's metric set). — [LinearB benchmarks](https://linearb.io/engineering-benchmarks/)

### Inferences
- In a fleet where agents write code fast, wait states (review pickup, merge queue, host-run steps, deploy batching) will dominate even more than in human teams. The LinearB AI-PR pickup multiplier is direct evidence that output outpaces review attention.
- Meta's lessons transfer directly: track the P75 or worst case of each wait stage, not only the median, and use a staleness threshold plus a targeted nudge rather than trying to predict review time.
- The low merge rate of AI PRs (32.7%) means discarded work and rework cycles, the %C&A term from section 1. Cycle-time reporting should count rounds per item and abandoned items, not just the durations of merged items (which suffer survivorship bias, as with GitLab's "only completed items count").

### Gaps
- Swarmia's benchmark data (review time, PR cycle time) was not retrieved.
- No primary numbers were found on the share of lead time spent in CI or build queues versus review across the industry. OTel defines the measures but publishes no benchmark.
- The LinearB PDF tier thresholds (elite/good/fair for pickup, review and deploy time) were not extracted. The PDF is at [assets.linearb.io](https://assets.linearb.io/image/upload/v1765300694/resources/LinearB_2026_Software_Engineering_Benchmarks_Report.pdf).
- The Google paper's exact latency definition (first comment vs approval) was not confirmed from the primary text.
