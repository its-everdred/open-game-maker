# Handoff: cutting the time from ask to shipped

For Kevin and a voice agent. About fifteen minutes. It covers the last two weeks, 15 to 29 November, on both the core repo and the games repo. The detail is in documents 01 to 05 in this folder.

## What we found

The typical ticket is fast. Half of all tickets go from filed to merged in about five hours, and reach prod about an hour later. The slow tickets are the problem. One in ten takes more than two days to merge, and nothing watches how long a ticket has sat in its current step.

Agents spend only about fifteen percent of a ticket's life actually working. The rest is waiting, and most of that waiting isn't for slots and isn't for you. The fleet used less than a third of its core slots and about half of its games slots, and slot limits explain under one percent of the time ready tickets waited. Once a review card reaches you, you answer in eleven minutes at the median. Neither the fleet size nor you is the bottleneck.

The time goes to tickets sitting in the wrong state. Five sinks stand out.

One. Finished tickets kept active. After a ticket's last pull request merged, games tickets spent about five thousand more ticket-hours looking busy, and core about seven hundred. That includes more than eleven hundred agent turns on work that was already done, nearly a third of all games agent time. The earlier ops study guessed about three hundred hours for this, so it is ten times bigger than we thought.

Two. Holds with no expiry. About five thousand ticket-hours sat parked or paused, mostly on core, with nobody asking whether the hold was still true.

Three. Ready but not started. About forty-six hundred ticket-hours sat ready to go but undispatched. The cause wasn't capacity. It was dependency holds, a missing-reference check, and twenty-two "I'm blocked" claims from agents that nobody ever confirmed or dismissed. Core spent about seventy hours with zero workers running while ready work waited.

Four. The review loop. From your verdict to the next round on your page takes five and a half hours at the median, against your fifteen-minute goal. About two thirds of that is the worker redoing the work, so the real lever is fewer rounds, not faster rounds. About thirty percent of sent-back rounds were spec errors: the ticket asked for the wrong thing or didn't attach your reference image. Half of all human-review time came after the code had already merged.

Five. Untriaged asks. Tickets filed with no agent label sat untouched for days. Your slowest asks of the fortnight were exactly these: the tiny Blobs back and settings buttons, the "GO" text overflowing the board, and the floating versus board, each about ten days to prod, most of it before anyone picked them up. A hundred and eighteen open tickets have never been queued.

Smaller sinks: the games merge path, about thirteen hundred pull-request hours, where the visual gate has no timeout and the core bump holds the merge lock. Hangs and orphaned claims, about a thousand hours. Engineering questions sent to you as blocking, about two hundred eighty hours. Daemon crashes and restarts, about forty-six fleet-hours. CI is not a problem: about twenty-five minutes per run, with forty-seven hours of flakes.

One thing is broken right now. RestoreBound has not reached prod since yesterday morning. Thirty-four publishes have failed on the release gate: an email address in a sprite file and a rights check on the card image. Its fix ticket closed, but the next publish failed the same way.

Finally, aiur can't see any of this today. Its analytics cover a single daemon run, and its logs only go back three days. Every number here was rebuilt by hand from GitHub labels and host logs.

## What we propose

One new aiur feature area called Flow. It sits beside the Fleet Autopilot the PC session proposed, and it is generic, so any project on the factory gets it. It has four parts.

First, a stage ledger. aiur records a timestamp for every step of every ticket: asked, filed, triaged, held, dispatched, each agent turn and its outcome, pull request opened, CI, merged, deployed, verified on prod, and each review round shown, answered and delivered. Steps aiur can't see, like a game publish or a review card appearing, are reported to it with a single command. Every moment of a ticket's life is then either work or a named wait, so "what is this waiting for" always has an answer.

Second, a Flow page and a time budget for each step. It shows time to merge and to prod, the slowest item in each step, and how many tickets are approved on the first round. Example budgets: one hour to triage, thirty minutes from ready to started, fifteen minutes for a round to reach you, ninety minutes from your verdict to the next round, and one day from filed to merged for nine tickets in ten.

Third, detectors. Each one fires when an item goes over its step's budget. They also catch:
- work on finished tickets;
- merged tickets left open;
- tickets nobody labelled;
- holds past their expiry;
- agents claiming they're blocked when the facts say otherwise;
- engineering questions being sent to you;
- a red main branch;
- a game or app that has fallen behind main on prod.

They start in report-only mode for a week, then fix things themselves one rule at a time.

Fourth, a continuous optimizer. Once a day it names the single biggest delay, applies or proposes one fix, writes down what it expects to happen, and checks the result the next day using the experiments feature aiur already has. Once a week it sends one short report: lead time this week against last, the current bottleneck, what changed, and whether it worked.

## Already in the Fleet Autopilot, and what's new

Already in the Autopilot plan, and reused rather than rebuilt:
- the ticket reconciler, which catches merged tickets and orphaned claims;
- the watchdog and age alerts;
- the single Executor inbox;
- reserved lanes;
- the merge pipeline;
- the release keeper;
- host jobs.

Flow plugs into each of them. The Autopilot's four age alerts become rows in the per-step budget, alerts go to its inbox, and the merge pipeline and host jobs report their step times.

New:
- the stage ledger;
- the Flow page and per-step budgets;
- the untriaged, hold-expiry and done-work detectors (the done-work one stops wasted turns);
- sorting your blocking questions into product versus engineering and reversible versus not;
- checking "I'm blocked" claims against facts;
- tagging the cause of each send-back;
- the daily optimizer loop.

## Phasing

Now, with no new aiur code: the Executor fixes RestoreBound, closes merged tickets that are still open, decides the twenty-two pending blocker claims, and triages the hundred and eighteen never-queued tickets. The ledger script from this study runs daily, so the hourly pass reports real cycle-time numbers.

Launch week, alongside Autopilot phase one: the stage ledger, and the done-work, merged-not-closed and untriaged rules in report mode.

Week two: the Flow page, the per-step budgets and the age detectors. The done-work rule starts acting.

Weeks three and four: question sorting, the blocked-claim check, a cap on rounds waiting for you, and send-back cause tags.

From week four: the optimizer loop.

Targets after four weeks: nine in ten tickets merged within a day, down from two days; wasted turns on finished work near zero; verdict to next round in about ninety minutes, down from five and a half hours; no ticket untriaged for over an hour.

## Decisions and questions for you

1. Should Flow be a feature area in aiur next to the Fleet Autopilot, built on the PC in the ops lane? I recommend yes, phased with the Autopilot so the two share the reconciler and the inbox.

2. What counts as done: merged, on prod, or verified working on prod? I recommend verified working on prod, with merged and on-prod shown along the way.

3. Can aiur stop an agent and close a ticket whose final pull request merged, once a week of report mode looks clean? I recommend yes, unless the ticket is explicitly marked as having a next rung.

4. For the mock-to-build ladder, should one ticket keep climbing rungs, or should each rung get its own child ticket? I recommend a child ticket per rung, so "done" is never ambiguous. The alternative is a next-rung marker on the same ticket.

5. Should every hold get an owner and an expiry, say three days, after which it pings the owner to renew or release? I recommend yes. Holds never release on their own, only on the owner's say.

6. Should only irreversible questions block, meaning spending, accounts, licences and deletions, with everything else shipping the agent's default for you to overturn later, and engineering questions going to the Executor and never to you? I recommend yes, made an aiur rule rather than an OGM habit.

7. What target do you want for the review loop? I recommend ninety minutes from your verdict to the next round as the first target, with your fifteen minutes as the stretch goal. The real gain is fewer rounds per ticket.

8. Should there be a cap on rounds waiting for you, roughly one sitting's worth, with workers building on the default while their round waits? I recommend yes, about ten.

9. What may the optimizer change by itself? I recommend reversible settings within set bounds, like timeouts, detector modes, batch sizes and caps within a range. Code changes and anything outside those bounds come to the Executor as a proposal or a ticket.

10. Should the voice and chat agents record the time you ask for something, so the clock starts at your ask and not when a ticket happens to be filed? I recommend yes. Today only sixteen tickets carry a time for your ask.

11. Batch merging on the games repo looks slower than single merges were: about three hours from ready to prod instead of thirty minutes. The publish outage skews that. I recommend re-measuring next week and merging singly whenever only one or two pull requests are waiting.

12. Should the Executor do the "now" fixes today: RestoreBound, closing merged tickets, deciding the blocker claims, and triaging the never-queued tickets? I recommend yes, RestoreBound first.

13. Is it fine for the weekly constraint report to replace most of the narrative in the hourly meta logs, with the hourly pass reduced to the numbers plus anything new? I recommend yes. It saves Claude tokens and gives you one page a week.
