# Queueing theory, constraints and continuous-improvement loops for a cycle-time optimizer

Scope: theory and practice for repeatedly finding and removing the biggest delay in a delivery system. The target is an AI coding-agent fleet whose scarce resources are agent slots, one human reviewer, CI and a merge lock. Research date: 2026-11-29. Some primary texts (Reinertsen's book, the DevOps Handbook, Rother's practice guide, the Google code-review paper) were reached only through excerpts or secondary summaries. Each such item says so.

## 1. Little's law, Kingman's formula, Reinertsen's flow principles, Kanban WIP limits

### Takeaway
Lead time = WIP / throughput (Little), so capping WIP caps lead time when throughput holds. Kingman shows that queue wait scales with ρ/(1−ρ) times variability. Above about 80 % utilisation wait time grows sharply, and it has no upper bound as utilisation approaches 100 %, so the scarce resources (reviewer, merge lock, CI) need slack and small batches, not full loading.

### Cited Findings
- **Little's law:** L = λW. L is the average number of items in the system, λ the long-run average effective arrival (or throughput) rate, and W the average time an item spends in the system. Rearranged for operations, W = L/λ: lead time = WIP ÷ throughput. — [Wikipedia: Little's law](https://en.wikipedia.org/wiki/Little%27s_law)
- **Assumptions:** the system must be stationary or ergodic, and stable (arrival rate = exit rate). If arrivals exceed exits, the queue grows without bound. The law does not depend on the arrival distribution, service distribution or service order, and it does not apply directly over finite intervals, so estimate its parameters with care. — [Wikipedia: Little's law](https://en.wikipedia.org/wiki/Little%27s_law)
- **Citation:** J. D. C. Little (1961), "A Proof for the Queuing Formula: L = λW", *Operations Research* 9(3):383–387. Morse published the form earlier and challenged readers to find a counterexample. — [Wikipedia: Little's law](https://en.wikipedia.org/wiki/Little%27s_law)
- **Manufacturing use:** Little's law is widely used to predict lead time from production rate and WIP. — [Wikipedia: Little's law](https://en.wikipedia.org/wiki/Little%27s_law)
- **Kingman's formula (G/G/1):** E(W_q) ≈ (ρ/(1−ρ)) · ((c_a² + c_s²)/2) · τ. ρ = λ/μ is utilisation, c_a and c_s are the coefficients of variation of inter-arrival and service times, and τ is the mean service time. The three factors are Utilisation × Variability × Time ("VUT"). The approximation is "generally very accurate, especially for a system operating close to saturation". — [Wikipedia: Kingman's formula](https://en.wikipedia.org/wiki/Kingman%27s_formula)
- **Citation:** J. F. C. Kingman, "The single server queue in heavy traffic", *Math. Proc. Cambridge Philos. Soc.* 57(4):902, Oct 1961, DOI 10.1017/S0305004100036094. — [Wikipedia: Kingman's formula](https://en.wikipedia.org/wiki/Kingman%27s_formula)
- **Utilisation factor:** ρ/(1−ρ) = 1 at ρ = 0.5 and 9 at ρ = 0.9. It grows without bound as ρ → 1. — [Wikipedia: Kingman's formula](https://en.wikipedia.org/wiki/Kingman%27s_formula)
- **Reinertsen Principle #6 (as excerpted):** "Visualize and limit WIP, reduce batch sizes, and manage queue lengths". The excerpt says:
  - Excess WIP "confuses priorities, causes frequent context switching, and increases overhead".
  - When a step reaches its WIP limit, "no new work is taken on".
  - Throughput rises with load only until near full utilisation. After that the system turns turbulent and throughput falls.
  - — [InformIT excerpt (SAFe text citing Reinertsen 2009)](https://www.informit.com/articles/article.aspx?p=2928185&seqNum=6)
- **Batch size, same excerpt:**
  - Small batches "go through the system more quickly and with less variability, which fosters faster learning".
  - Optimal batch size balances holding cost against transaction cost, a U-curve.
  - Automation and CI lower transaction cost, which makes small batches economical.
  - Wait time = queue length ÷ processing rate (Little), so "the easiest method to reduce wait time is to reduce the queue length".
  - — [InformIT excerpt](https://www.informit.com/articles/article.aspx?p=2928185&seqNum=6)
- **Reinertsen, per secondary summaries:**
  - The goal is to reduce the *economic cost* of queues, not only their size. Delay cost usually rises linearly with queue size.
  - Reducing batch size is "usually the single most cost effective way to reduce queues".
  - Sequence by cost of delay: of two equal-duration jobs, serve the higher-delay-cost one first. Rank by CD3 (Cost of Delay ÷ Duration), the basis of WSJF.
  - These come from summaries, not the book's text. — [SlideShare summary](https://www.slideshare.net/slideshow/the-principles-of-product-development-flow-a-summary/72489409); [Medium: Creating Lean Product Development from fundamentals](https://medium.com/prodman-notes/creating-lean-product-development-from-fundamentals-300c188ed6f3); [Goodreads book record](https://www.goodreads.com/en/book/show/6278270-the-principles-of-product-development-flow)
- **Kanban evidence, BBC Worldwide (Middleton & Joyce, *IEEE Trans. Eng. Mgmt.* 59(1):20–32, 2012):**
  - A 9-person team used lean/Kanban practices for 12 months.
  - Lead time improved 37 %, delivery consistency rose 47 % and customer-reported defects fell 24 %.
  - Lead time was measured from "waiting to be worked on" to completion.
  - — [Middleton & Joyce PDF (QUB)](https://pureadmin.qub.ac.uk/ws/files/724967/Lean%20Software%20Management%20BBC%20Worldwide%20Case%20Study%20Feb%202011.pdf); [Kanban Tool summary](https://kanbantool.com/kanban-library/case-studies-devops/lean-software-management-bbc-worldwide-case-study)
- **Kanban evidence, Sjøberg, Johnsen & Solberg, "Quantifying the effect of using Kanban versus Scrum: A case study", *IEEE Software* 29(5):47–53, 2012:**
  - A company asked the University of Oslo to quantify its belief that switching from Scrum to Kanban had improved lead time, quality and productivity.
  - Snippets say Scrum lead times in 2010 matched the Kanban period, and the long Scrum lead times fell in 2009. The effect is therefore less clean than headline claims suggest.
  - Full text not read. — [SINTEF publication record](https://www.sintef.no/en/publications/publication/1637884/)

### Inferences
- **Worked Kingman numbers (M/M/1, c_a = c_s = 1):** mean queue wait = ρ/(1−ρ) × service time. That is 1× at 50 %, 4× at 80 %, 9× at 90 % and 19× at 95 %. A human reviewer who takes 10 min per review and is busy 90 % of the time puts about 90 min of average wait on each item before review starts.
- **Variability multiplies wait directly.** Agent rounds of mixed size (some 5-min, some 3-h) raise c_s, and bursty arrival raises c_a. Halving variability halves the wait at the same utilisation. Small, uniform review units therefore help twice: smaller τ and smaller c_s.
- **Little's law as a monitor.** Each stage (queued → agent running → CI → review → merge lock → deploy) can log its count (L) and completions per hour (λ). The implied W = L/λ per stage, checked against measured stage times, finds the stage where most time goes without per-item tracing.
- **WIP limits for an agent fleet.** Capping items in "awaiting human review" (for example, no new rounds dispatched to review while N are unseen) is the direct Little's-law lever on review lead time. Without it, more agent slots only lengthen the review queue.
- **Cost-of-delay sequencing (CD3/WSJF)** gives a deterministic priority order for queued tickets, and code can compute it.

### Gaps
- I did not read Reinertsen's book. Exact principle numbers and wording (for example Q1–Q16, B1–B22, W1–W23) and his specific numbers (for example the "85 %" utilisation guidance some summaries attribute to him) could not be checked against the text.
- No controlled, peer-reviewed study isolates the effect of WIP limits alone. The BBC study bundles many lean practices.
- Full-text numbers for Sjøberg et al. were not read.

## 2. Theory of constraints: five focusing steps, drum-buffer-rope, TOC in software and DevOps

### Takeaway
The system's throughput is set by one constraint. Find it, run it at full output (exploit), pace everything else to it (subordinate), and only then add capacity (elevate). Repeat, because the constraint moves. A tuning effort at any other stage pays only if it feeds or protects the constraint.

### Cited Findings
- **Five Focusing Steps (Goldratt; the TOC Institute calls them POOGI, the Process of On-Going Improvement):**
  1. Identify the constraint.
  2. Decide how to exploit it.
  3. Subordinate everything else to that decision.
  4. Elevate the constraint.
  5. If the constraint has moved, go back to step 1.
  - These steps assume the system's goal and its measures are already defined. — [TOC Institute: Five Focusing Steps](https://www.tocinstitute.org/five-focusing-steps.html)
- **TOC Institute guidance:**
  - Investing too soon raises risk unnecessarily: "Only elevate once exploitation & subordination (Steps 2 & 3) is fully complete, if at all!"
  - Buffers come from the exploit and subordinate steps. They sit *before* the constraint so it is never starved.
  - — [TOC Institute](https://www.tocinstitute.org/five-focusing-steps.html)
- **Drum-buffer-rope:**
  - The drum is the constraint's pace. The buffer, measured in *time* from work release to arrival at the constraint, protects the drum from starving. The rope is the feedback that releases new work in step with the constraint.
  - Non-constraints should have protective capacity, running slightly above the constraint's capacity to absorb variability without piling up inventory.
  - — [Masaryk Univ. lecture: Drum Buffer Rope](https://is.muni.cz/el/econ/podzim2020/MPH_AOPR/um/Drum_Buffer_Rope_20201130.pdf); [6sigma.us: DBR](https://www.6sigma.us/six-sigma-in-focus/drum-buffer-rope-dbr/); [PMI: DBR vs Critical Chain buffering](https://www.pmi.org/learning/library/drum-buffer-rope-critical-chain-buffering-8526)
- **Buffer management:**
  - Buffers are split into green, yellow and red zones. Red-zone penetration means the constraint's schedule is at risk and triggers action.
  - The causes of red-zone penetration are analysed and used to reduce variability and resize buffers.
  - No authoritative numeric threshold (such as a fixed %) was found. The common practitioner convention is thirds. — [6sigma.us: DBR](https://www.6sigma.us/six-sigma-in-focus/drum-buffer-rope-dbr/)
- **TOC in DevOps:**
  - "In any value stream there is one and only one constraint, and any improvement not made at that constraint is an illusion" is attributed to Goldratt as quoted in *The DevOps Handbook*.
  - Exact wording comes from a quote aggregator, not the book. — [Goodreads quote](https://www.goodreads.com/quotes/10178557-continually-identify-and-elevate-our-constraints-to-reduce-lead-times)
- **Placement of improvements (Phoenix Project notes):** improvements *after* the bottleneck are useless because that stage stays starved. Improvements *before* it only pile more inventory at the bottleneck. — [Goodreads notes on The Phoenix Project](https://www.goodreads.com/notes/38191426-the-phoenix-project/39568008-jim-fahey)
- **Worked DevOps example:** a twice-weekly 2-hour deploy to a test lab, followed by 1.5 days of testing per drop, is the constraint. Only more flow through that step raises overall throughput, and speeding up testing moves the bottleneck elsewhere. — [UrbanCode slides: Pushing the bottleneck](https://de.slideshare.net/Urbancode/2013-08pushingthebottleneck)
- **DevOps Handbook 2nd ed. excerpt** (Part I, value streams and flow): [IT Revolution PDF excerpt](https://itrevolution.com/wp-content/uploads/2022/06/DOHB2_Excerpt.pdf). The typical progression of constraints it describes (environment creation → deployment → test setup and run → overly tight architecture) is commonly cited but was not verified in this pass.

### Inferences
- **Identifying the constraint from data:** the constraint is the stage with the largest *waiting* queue just before it, with high utilisation, while the stages after it are starved. In Little's-law terms, it is the stage with the highest L·W share of end-to-end time and near-100 % busy time. For this fleet the candidates are the human reviewer (one server), the merge lock (one server, serial) and CI (a few servers). Agent slots (many servers) are rarely the constraint unless capped.
- **Exploiting a human-reviewer constraint means:**
  - Never let him wait on an empty or broken item: pre-verify media and links.
  - Give him the highest cost-of-delay items first.
  - Batch his context: one game at a time.
  - Strip items that don't need him: default-and-override, see section 5.
- **Subordinating means** capping agent dispatch of *new review-bound rounds* to his consumption rate (the rope), instead of keeping every slot busy.
- **Exploiting a single merge lock means:**
  - Batch merges (the merge-queue bisection pattern).
  - Never hold the lock during avoidable work.
  - Keep a ready buffer of green PRs so the lock never idles.
- **Buffer in time:** keep enough ready, verified review items to cover his expected next session, and no more. That is DBR's time buffer at the drum.
- **Anti-pattern:** tuning agent speed while review latency dominates is "an illusion" per TOC. The loop must show which stage dominates before it chooses a fix.

### Gaps
- I did not reach Goldratt's own texts (*The Goal*, *The Haystack Syndrome*) or Schragenheim's buffer-management sizing rules. No primary numeric red-zone thresholds were found.
- No quantified TOC-in-software case study with before/after numbers was found in this pass.

## 3. Continuous-improvement loops: kaizen, Toyota Kata, PDCA, andon and stop-the-line on a cadence

### Takeaway
Toyota Kata turns improvement into a repeated, measured experiment cycle. Know the direction and grasp the current condition with data. Set the next target condition. Then run small PDCA experiments toward it, each with a stated prediction checked afterwards, coached daily. Andon makes the signal cheap: a pull is a request for help first and a line stop second.

### Cited Findings
- **Improvement Kata (Rother), four steps:**
  1. Understand the direction or challenge.
  2. Grasp the current condition.
  3. Establish the next target condition.
  4. Iterate toward it with experiments.
  - Daily coaching cycles with the five questions run alongside. — [Univ. of Michigan Toyota Kata site (Rother materials)](https://public.websites.umich.edu/~jmondisa/TK/The_Improvement_Kata.html); [IK Reference Guide PDF](https://public.websites.umich.edu/~jmondisa/TK/KATA_Files/IK_Reference_Guide.pdf)
- **Coaching Kata five questions (Rother's 5Q card):**
  1. What is the Target Condition?
  2. What is the Actual Condition now?
  3. What obstacles do you think are preventing you from reaching the target condition? Which one are you addressing now?
  4. What is your next step (next experiment)? What do you expect?
  5. When can we go and see what we have learned from taking that step?
  - The search snippets confirmed questions 1, 2 and 4 verbatim. The wording of 3 and 5 follows the published 5Q card ([5Q Card PDF](https://public.websites.umich.edu/~jmondisa/TK/KATA_Files/5Q_Card.pdf)) but I did not fetch it to verify. — [Univ. of Michigan: The Coaching Kata](https://public.websites.umich.edu/~jmondisa/TK/The_Coaching_Kata.html)
- **Coaching cycle:** the headline questions are scripted and follow-up questions are not. One source says a cycle typically runs under 20 minutes. — [Univ. of Michigan: The Coaching Kata](https://public.websites.umich.edu/~jmondisa/TK/The_Coaching_Kata.html)
- **Andon is two steps:** a first pull alerts the team leader, and there is a window to fix the issue. Only if it can't be fixed in that window does the line stop. — [Toyota UK: Andon – TPS guide](https://mag.toyota.co.uk/andon-toyota-production-system/); [Wikipedia: Andon (manufacturing)](https://en.wikipedia.org/wiki/Andon_(manufacturing))
- **Pull frequency:**
  - A 2007 BBC report, cited by Mark Graban, put Toyota Georgetown at about 2,000 andon pulls a week against about 2 at a Ford plant.
  - Other estimates (Gemba Academy: about 5,000 a day) conflict with it. Treat the figures as orders of magnitude.
  - The point is that frequent, cheap signals are the healthy state. — [LeanBlog: 2,000 vs 2](https://www.leanblog.org/2007/02/toyota-ford-andon-cord-culture-difference/)
- **The response matters as much as the signal:** an andon is only as useful as leadership's response to a pull. — [IndustryWeek: Andon is a signal](https://www.industryweek.com/operations/continuous-improvement/article/55394935/andon-is-a-signalbut-leaderships-response-is-the-critical-part)

### Inferences
- **An hourly "cycle-time optimizer" pass maps onto the kata:**
  - Direction: for example, median verdict → next visible round ≤ X h.
  - Current condition: the measured median and p75/p90 and the slowest stage, from data.
  - Next target condition: one stage metric with a date.
  - Obstacle list: one obstacle per pass.
  - Experiment: a change *plus a written prediction*.
  - Next pass: compare the prediction with the result.
  - Without the written prediction it is not PDCA, only activity.
- **Agent andon:** any agent or script that hits an unexpected state raises a cheap, structured signal (a "help" line with stage and ticket). Only unresolved signals past a time window escalate to a "line stop" (pause dispatch on that lane). A high pull rate that gets answered is healthy. A low pull rate with long silent stalls is the Ford pattern.
- **Measured before/after:** each change records the metric over a fixed window before and after it, with the same window length, and the p75 as well as the median.

### Gaps
- No quantified studies of Toyota Kata outcomes in software teams were found in this pass.
- Rother's *Toyota Kata Practice Guide* was not read directly.

## 4. SRE practice: toil budget, SLOs and error budgets, burn-rate alerting, symptom alerting, dead-man's switches, per-stage latency SLOs

### Takeaway
Google caps toil at 50 % of each SRE's time and measures it over quarters. It alerts on user-visible symptoms using multi-window burn rates, and pages only on actionable, novel problems. The same machinery fits pipeline stages: define a latency SLO per queue (for example "95 % of review items seen within 4 h"). Then alert on the burn rate of that budget instead of on raw counts, and protect the monitor itself with a heartbeat.

### Cited Findings
- **Toil definition:** work that is "manual, repetitive, automatable, tactical, devoid of enduring value, and that scales linearly as a service grows". Meetings, HR and other overhead are not toil. — [Google SRE book, ch. 5 Eliminating Toil](https://sre.google/sre-book/eliminating-toil/)
- **50 % cap:**
  - Each SRE should spend ≤ 50 % of their time on toil and ≥ 50 % on engineering. Toil is averaged over a few quarters or a year because it is spiky.
  - On-call alone sets a floor of about 33 % in a 6-person rotation and about 25 % in an 8-person rotation.
  - Quarterly surveys found an average of about 33 % toil, ranging from 0 % to 80 % per person.
  - The top sources were interrupts, on-call response, and releases and pushes.
  - — [Google SRE book, Eliminating Toil](https://sre.google/sre-book/eliminating-toil/)
- **Burn rate** is "how fast, relative to the SLO, the service consumes the error budget". With a 99.9 % SLO over 30 days, a constant 0.1 % error rate is burn rate 1. — [SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- **Recommended multiwindow, multi-burn-rate alerts (99.9 % SLO):**

  | Severity | Long window | Short window | Burn rate | Budget consumed |
  |---|---|---|---|---|
  | Page | 1 h | 5 min | 14.4 | 2 % |
  | Page | 6 h | 30 min | 6 | 5 % |
  | Ticket | 3 d | 6 h | 1 | 10 % |

  Make the short window 1/12 of the long window so the alert resets soon after the problem ends. — [SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- **Low-traffic caveat:**
  - One failure in 10 requests per hour is a 1,000× burn rate for a 99.9 % SLO, which pages on noise.
  - Remedies include synthetic traffic, grouping small services, client retries, or a lower SLO or longer window.
  - Synthetic traffic can mask real user errors. — [SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- **Four golden signals:** latency, traffic, errors and saturation. Saturation needs a utilisation *target* because "systems often degrade before reaching 100 % utilization". — [SRE book, Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/)
- **Symptoms over causes:** spend far more effort catching symptoms (what's broken) than causes (why). Alert on causes only when they are very definite and imminent. — [SRE book, Monitoring](https://sre.google/sre-book/monitoring-distributed-systems/)
- **Paging rules:**
  - Every page must be actionable and must need intelligence. A page that merits only a robotic response shouldn't be a page.
  - Pages should be about novel problems.
  - People can react with urgency only a few times a day before fatigue.
  - Page frequency is reviewed per shift in quarterly reports.
  - — [SRE book, Monitoring](https://sre.google/sre-book/monitoring-distributed-systems/)
- **Black-box vs white-box:** black-box (user-view) checks suit paging on active problems. White-box (internals) checks catch imminent and retry-masked failures. — [SRE book, Monitoring](https://sre.google/sre-book/monitoring-distributed-systems/)
- **Dead-man's switch:**
  - A "Watchdog" alert has an always-true condition (`vector(1)`) and is routed to an external service. That service alarms when the expected heartbeat *stops*. Dead Man's Snitch, for example, checks hourly for a check-in during the previous hour.
  - The switch must be tested by stopping the monitor, and the checker must run on separate infrastructure.
  - A Watchdog proves only that the alert pipeline works, not that each individual alert does.
  - — [Prometheus Operator runbook: Watchdog](https://runbooks.prometheus-operator.dev/runbooks/general/watchdog); [GitLab runbook: Prometheus Dead Man's Snitch](https://runbooks.gitlab.com/monitoring/prometheus-snitch/); [PromLabs: End-to-end watchdog alerts](https://training.promlabs.com/training/monitoring-and-debugging-prometheus/metrics-based-meta-monitoring/end-to-end-watchdog-alerts/)

### Inferences
- **Per-stage latency SLOs:** treat each queue as a service whose "good event" is an item leaving within its target time. Examples:
  - 95 % of green PRs merged within 30 min of green.
  - 90 % of verdicts reach the worker within 5 min.
  - 90 % of review rounds visible to the reviewer within 2 h of dispatch.
  - The error budget is then the share of items allowed to miss, and burn-rate alerts on that ratio replace "is anything stuck?" checks.
- **Use the ticket tier, not the page tier.** Because the fleet's volume is low (tens of items a day), the low-traffic caveat applies. Use longer windows (6 h / 3 d), alert on count of breaching items, or emit synthetic heartbeat items through each stage (a canary ticket).
- **Toil cap for the orchestrator:** measure the share of Executor (LLM) turns spent on manual relays, re-queues and restarts. Toil over about 50 % means the loop's next experiment should automate the top toil source, not tune throughput. This matches Google's top-toil list (interrupts, releases/pushes).
- **Dead-man's switches** suit every long-running listener and loop: each writes a heartbeat, and an external check alarms on silence. This catches the "loop running old code" and "listener died with the session" failure class.

### Gaps
- No published example of SLOs applied explicitly to internal pipeline *queue latency* (as opposed to request latency) was found. The mapping above is my inference.
- The SRE Workbook's "Implementing SLOs" chapter (SLI menu, choosing targets) was not fetched in this pass.

## 5. Human-in-the-loop bottlenecks: single-approver queues, review batching, async decision latency, default-and-override

### Takeaway
Review latency is driven mostly by its tail (p75/p90), and it is cut most effectively by:
- getting the item in front of the reviewer at the right moment (nudges, a next-item flow, good routing);
- making most decisions reversible defaults that ship unless overridden.
A guardrail ("eyeball time") must show the speed-up isn't rubber-stamping.

### Cited Findings
- **Meta, Time In Review** ("how long a diff is waiting on review across all of its individual review cycles"):
  - In 2021 the median was "only a few hours" but P75 had grown by up to a day.
  - P75 became the north-star metric because developer satisfaction tracked it.
  - Guardrail: "Eyeball Time", the total time reviewers spent looking at a diff, to catch rubber-stamping.
  - — [Meta Engineering, 2022-11-16: Improving code review time at Meta](https://engineering.fb.com/2022/11/16/culture/meta-code-review-time-improving/)
- **Meta, Stale Diff Nudgebot:**
  - Pings the reviewers most likely to act on stale diffs, with context and quick actions.
  - Average Time In Review fell 7 % (adjusted to exclude weekends), and the share of diffs waiting > 3 days fell 12 %.
  - The DX summary of the paper reports −6.8 % (p = 0.049) in an opt-in trial with 15 teams, with no significant guardrail regressions, followed by a full rollout.
  - Per DX, a "stale" diff is one with no action for 24 h, roughly the slowest 25 %. — [Meta Engineering](https://engineering.fb.com/2022/11/16/culture/meta-code-review-time-improving/); [DX newsletter: Accelerating code reviews with nudges](https://newsletter.getdx.com/p/accelerating-code-reviews-with-nudges)
- **Meta, Next Reviewable Diff** (serves the reviewer the next relevant diff in-flow): review actions per day rose 17 %, and its users took 44 % more review actions than the average reviewer. — [Meta Engineering](https://engineering.fb.com/2022/11/16/culture/meta-code-review-time-improving/)
- **Meta, reviewer recommender:**
  - Top-3 accuracy rose from < 60 % to about 75 %, and diffs reviewed within 24 h rose 1.5 %.
  - A related paper reports −11.6 % time-in-review from randomly assigning one of the top three expert reviewers, with no guardrail regressions.
  - — [Meta Engineering](https://engineering.fb.com/2022/11/16/culture/meta-code-review-time-improving/); [arXiv 2312.17169: Improving Code Reviewer Recommendation](https://arxiv.org/html/2312.17169v2)
- **Google (Sadowski et al., ICSE-SEIP 2018), per course summaries:**
  - Median end-to-end review latency is under 4 h. Median first response is under 1 h for small changes and about 5 h for very large ones.
  - About 70 % of changes are committed within 24 h of being mailed.
  - Comparisons: Rigby & Bird report median time to approval of 17.5 h at AMD and 15.7 h at Chrome OS.
  - These figures come from secondary summaries, not the paper's text. — [Google Research: Modern Code Review, a case study at Google](https://research.google/pubs/modern-code-review-a-case-study-at-google/); [Waterloo course summary](https://plg.uwaterloo.ca/~migod/846/current/summaries/10-Youssef-GoogleCodeReview-summary.pdf)
- **Amazon (Bezos 2016 shareholder letter), high-velocity decisions:**
  - "Many decisions are reversible, two-way doors. Those decisions can use a light-weight process."
  - "most decisions should probably be made with somewhere around 70% of the information you wish you had. If you wait for 90%, in most cases, you're probably being slow."
  - "Disagree and commit."
  - Escalate misalignment quickly, because "Without escalation, the default dispute resolution mechanism for this scenario is exhaustion."
  - — [Amazon 2016 Letter to Shareholders](https://www.aboutamazon.com/news/company-news/2016-letter-to-shareholders)

### Inferences
- **Classify every human decision once (code or an LLM classifier) as a two-way door or a one-way door.**
  - Two-way doors (look, layout, minor UX): the agent ships its recommendation by default, and a later verdict triggers rework. They never block the queue.
  - One-way doors (spend, accounts, licences, irreversible deletes) block, and get a decision deadline plus a reminder.
  - This removes the human from the critical path of most items, which is TOC's "offload the constraint".
- **Measure the human-review stage the way Meta does:** time-in-review at P75 as the north star, a guardrail for rubber-stamping (time spent per item, or the rate of later reversals), and a staleness nudge at about the p75 threshold.
- **Batching for a single reviewer is a U-curve (Reinertsen).**
  - Per-item notifications have a high transaction cost: interruptions and attention.
  - Big daily dumps have a high holding cost: delay and stale context.
  - A cadence of small, homogeneous batches (one game, 3–6 decisions) with media inline is the likely optimum. A "next item" flow raises throughput, per Meta's 17 % / 44 % numbers.
- **Kingman applied to one reviewer:** because utilisation near 100 % explodes wait, the loop should cap the number of open review items, the WIP limit at the drum. Keeping more ready items queued for him lengthens the wait and gains nothing.

### Gaps
- No primary study was found on async human-approval latency in AI-agent pipelines specifically. The patterns above are transferred from code review and management practice.
- No empirical source was found quantifying the "decision deadline / default-on-timeout" pattern (for example, a lazy-consensus timeout) with before/after numbers.
- The Google code-review paper was not read in full. Its figures come from summaries.
