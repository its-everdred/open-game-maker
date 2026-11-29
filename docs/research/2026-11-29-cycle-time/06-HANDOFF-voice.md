# Handoff: "five hours feels slow" and how we cut the full timeline

For Kevin and a voice agent. The spoken part is the answer, the five levers, your five questions and the first six decisions: about ten minutes. The other decisions are written for your review page, one tap each. It covers 15 to 29 November on the core repo and the games repo. The detail is in documents 07 and 08 in this folder, with 05 for the aiur design. Every saving here is an estimate. Nothing was built or tested yet.

## The answer first

Today, half of all tickets go from filed to merged in about five hours, and are live about an hour after that. Inside that typical five to six hours, the agent is thinking or editing for about thirty-four minutes. Ten percent. Half the time is queues, a quarter is machines running builds and tests, a tenth is redoing work after a red test run, and people are about one percent. That split comes from twenty-two core tickets, mostly from days when the fleet was capped, so read it as a guide.

For a small change it is worse in proportion. On the goblin head icon, the fix was committed thirteen minutes after you spoke, and two hours later it still was not live. We traced four small asks from the last two days. None was live and checked inside two hours.

The target. A small change to one game: about twenty minutes from your words to live and checked. A small change to the app: about thirty minutes, when the hourly deploy slot is free, and not at night. A normal feature: ninety minutes to two hours. That last one is a goal, not a measurement. This week, with no aiur changes, we can reach roughly forty-five minutes for a small game change, seventy-five for a small app change, and two and a half to three hours for a normal core feature.

The five biggest levers.

One. Stop wasting the workers' time. aiur ends a worker's turn whenever one of its code-review helpers finishes, and the commands the worker has running die within a second. Whether aiur or Codex does the kill is not settled. More than seven hundred commands died that way in four days. We could trace about half of the kill moments, and seven in ten of those followed a helper finishing. So the proven saving is about thirty-eight hours of worker time a week, and up to fifty-four. Separately, the lint check we tell every core worker to run never passed in fifty-seven tries. It cannot pass. Most of those tries were also killed runs, so the two overlap. And core wakes each waiting worker every five minutes to look at a test run that takes twenty-nine. Fixing these gives back worker time. It does not shorten the wait for a worker.

Two. Deploy when something merges. Today a merged core change waits about half an hour before anything notices, because one script does everything in a row and then sleeps. A core fix that a game needs takes almost two hours to reach the games repo. This saves about thirty minutes on a change to the services. Four in ten core changes touch the app itself, and those still wait for the hourly deploy slot.

Three. Core's test run. A full green run takes twenty-nine minutes, up from sixteen two weeks ago, and it runs every package for every change. aiur already reruns a known flaky test once, but the tests themselves have no retries. Split into parallel parts with a fast first check, a run should take ten to twelve minutes.

Four. The games merge path. One lock covers testing, merging and publishing. The automatic core update takes that lock about nine times a day, always ahead of waiting work, and republishes all four games. And any visual change waits for a look from one of my background sessions. Since batching began on the twenty-third, a typical games change waits about an hour between ready and its tests starting. Over the whole two weeks it was about half an hour.

Five. A fast lane, and a "live" we can trust. A two-line fix goes through the same ceremony as a feature. And when a check goes red, nothing happens. Breakage that players could see added up to between a hundred and sixty and a hundred and ninety hours in two weeks. That is a sum across eight incidents, not hours on the clock. You found five of the twelve breakages before any check did.

## Your five questions

Can games test only their own changes? They already do, since the twentieth. What still ties the games together is the core update, which tests and republishes all four games every time, the single merge lock, and batches that mix games. About three in ten core updates provably change nothing any game runs. Core is the repo that tests everything for every change, and that is lever three.

Can we break games less, and never block a fix behind another breakage? Four things. Check the path you actually use: Safari on an iPhone, as owner, on the draft link. Make a red check act: the broken build does not replace the working one, and a ticket opens by itself. Rehearse platform changes by publishing a small test game before they reach prod. That would have kept game fixes shipping through the publish outage, which lasted eighteen to twenty-eight hours depending on the game, with no game built at all for about nineteen. And let a fix merge alone, ahead of bulk work.

Can we increase stability? Part of this is already in place: since the twenty-ninth, a new aiur build is swapped in only after it has run on the PC first, and the NUC rebuilds aiur at most every six hours. What is still missing: the new build should have to dispatch one real ticket before the swap, and roll back by itself if dispatch stops. On the twenty-eighth one build refused every dispatch for over an hour, and another crashed thirteen times. The daemons should run as supervised services with a watchdog that does not depend on my session. And restarts should keep their workers: a rework that falls across a restart waits forty minutes to six hours instead of under a minute. Up to four fifths of rework waiting sat across a restart; that is an estimate.

Can we improve testing? Yes: parallel core tests with retries and a quarantine list, a quick check workers can actually pass before they push, Safari's engine in the test runs, the boot check that has been switched on in name and has never once run, and screenshots that give up after ninety seconds instead of ten minutes. Why the screenshots hang, we do not know yet.

Can we improve the ticket lifecycle and the build queue? The slow tickets all sat in a state with no exit: an error nobody answered, a draft waiting for me, a ticket nobody labelled. One errored ticket held eleven others for twenty-seven hours. aiur already raises alarms for most of this, and about seventeen thousand of them sit unread. So the fix is not more alarms. Each stuck state should end in one decision put to me, ranked by how many tickets it holds. On the build queue itself: core's build queue has been switched off since the twenty-eighth, because it hangs the daemon at start-up. It goes back on when that aiur fix is running. Its stored lists are stale, nineteen lists with about eighty items, one of them stuck at zero of twenty-eight since early November, and I will clear them first. So far the queue being off has cost nothing we can measure, because every waiting core ticket is held by a dependency, not by its place in line.

## What changed from the first audit

Four corrections. First, slots do matter for the typical ticket on a busy day: a ready ticket waited about ninety minutes for a worker in our sample. But the cause was Codex quota and the host's CPU load gate, not the size of the machine, and not wasted turns. Second, aiur is closing game tickets right after a review round merges, before you approve, because it cannot read the pull request text. Your hold labels were the only thing stopping more. That must be fixed before any "close finished tickets" rule is switched on. Third, about half of your complaints this week were about the card, not the work: a duplicate, or something you could not play. Half of the duplicates were approvals with a complaint attached, so they cost you a look, not a round. Fourth, "finished tickets kept active", the first audit's top cause, is far smaller than it said. That number counted everything after a ticket's first merge, and most of that was real new rounds. Truly empty turns after a merge were about three percent.

Some ideas did not survive checking. Priority inheritance would not have helped. The PC did not strand those two old tickets. Merging the four green draft pull requests would be wrong, because none of them is finished: two need a games-repo half, one needs an export run on the host, one misses its acceptance list. A queue that pulls old backlog in by itself has no proven saving. And I looked at rewriting aiur in Rust or TypeScript: all four cases, including the two arguing for a rewrite, concluded it does not pay back.

## The plan

Now, before launch: one config line to stop the five-minute wake-ups. One stale line in my own skill about priority zero. The RestoreBound content fix, so it has a release again. Three aiur defects reported as top priority: the killed commands, the wrong ticket closes, and a blocker alert that never fires. And my decisions on the stuck component-library ticket and the four drafts.

This week after launch, with no aiur changes. On the host: deploy on merge, publish outside the merge lock, an automatic blank-screen test so visual changes stop waiting for my look, a CPU cap on my own sessions, and a weekly pacing budget so launch work never meets the Codex wall. On core: parallel tests, a lint check that can pass, dependencies installed before the worker starts. On the games repo: a local mirror and a per-game checkout, which cuts three to five minutes from every new game workspace, and review screenshots kept out of the repository from now on. In parallel, the aiur defects go through aiur's own merge queue.

Weeks two and three: the Fleet Autopilot's first phase, with stuck states that end in a decision, the release test that needs a real dispatch, the iPhone-path check, and broken builds that do not go live.

Weeks three to five: the fast lane, merge lanes per game inside aiur, and what I call Flow: a record on every ticket of when each stage started and ended, including when it was live and when it was checked.

After that, a daily job that names the single biggest delay and tries one change against it.

## Already in the Fleet Autopilot plan, and what is new

Already there, and reused: the job that compares every ticket's labels with the facts, the watchdog and age alerts, the single Executor inbox, slots reserved per label, an automatic judge for screenshots, the local merge queue, the rule that a new aiur build runs on the PC first, daemons that restart themselves, and jobs the NUC runs on a worker's behalf.

Also already filed as core tickets, so I will not file them twice: workers taking their own screenshots, the core update as a service, the review relay as a service, the publish record, and the check that what is running matches main. The review relay itself already moved to a supervised service on the twenty-ninth.

Four corrections to the Autopilot plan. The "merged means closed" rule must wait for the fix I mentioned. Alerts must end in actions. The PC-first rule must also require a real dispatch. And the merge queue needs a lane per game.

New, and in no plan yet: the killed-commands fix; a "waiting on" state so workers stop taking empty turns; the fast lane with its own short prompt; most of core's test work; holding back a build whose check is red; the rehearsal publish; a check before a card reaches you; one page for every blocking question; showing you the target before a ticket starts; a pacing budget for provider quota; and the Flow record with live and checked times.

## Decisions for you: six to speak now

These gate this week. One at a time.

1. You said on the twenty-ninth that fleet management belongs in aiur, not in my scripts. The quickest wins this week are edits to scripts I already run. May I make those as stopgaps, each with its aiur replacement named? I recommend yes, for the host list in document 08 only.

2. Should the aiur defects, killed commands, wrong closes and the silent blocker, go ahead of all new aiur features? I recommend yes.

3. Should we add a fast lane for small changes and urgent fixes: a short prompt, merge alone, ship on the worker's own evidence, with your verdict after? I recommend yes, limited to two at a time, with size rules checked by code. A worker reserved for that lane is not proven to help, so I would leave it out at first.

4. In the fast lane, may the worker skip the plan step, the eight-reviewer pass, host screenshots and my look? The game's own tests, the release gate, the real-path check and a picture on your card are never skipped. I recommend yes.

5. Visual changes today wait for my look. Should an automatic blank-screen and right-scene test replace it, with my look only when that test fails? Nothing merges without that test passing. I recommend yes. My look did once catch a blank phone menu, so the automatic test has to catch that first.

6. The games repo holds over a gigabyte of old review screenshots. May I remove them from the main branch once they are copied to the asset folder? I recommend yes. It needs your OK because it deletes files. It stops the pile growing and stops them blocking a release. It does not by itself make new workspaces faster; the mirror does that.

And one question you asked me to bring back, ahead of any aiur refactor: you want each lane of work to run as a defined workflow you can see in the app. Claude Code has native workflows; we have none saved yet. You said you have thoughts first. What are they?

## More decisions, for your review page

7. Codex quota was the main cause of the longest wait in a typical ticket. Falling back to Claude already happens, and it failed because both were at their limit. Three ways to add room: a weekly pacing budget per lane, more work on the PC's workers, or another provider login. I recommend the pacing budget now, the PC for non-launch core work as it runs today, and another login only if a week of numbers shows the wall again, since that is spending.

8. Should Flow, the per-ticket stage record, be a feature area in aiur beside the Fleet Autopilot? I recommend yes, sharing its ticket checker and inbox.

9. What counts as done: merged, live, or checked working on the real path? I recommend checked working, on Safari as owner.

10. The NUC is told to fill itself until tasks are waiting for the processor eighty percent of the time. Your standing words are "maximize agent count". Lowering it makes each turn faster and makes tickets wait longer for a turn. I recommend leaving it for now, taking the free wins first, and deciding after a week of numbers.

11. You said to always run aiur at latest main. Restarts cost us this week. Should upgrades happen in at most two windows a day, and only after the new build passes a real-dispatch test? I recommend yes.

12. Should a red check stop a build going live and open its own ticket, and should a bad platform deploy roll back by itself? I recommend yes, after the iPhone-path check is trustworthy.

13. Should a ticket be stopped and closed once its final pull request has merged? I recommend yes, but only after aiur can tell a final merge from a review round, and never for a ticket still in your review.

14. For the mock-to-build ladder, one ticket per step, or one ticket that climbs? On the sixteenth you chose one ticket that climbs. I recommend reversing that: one per step. The Blobs faces mock ticket stayed open and held the build tickets behind it for about two days. That is one case.

15. Should every hold have an owner and an expiry, about three days, that asks the owner to renew or release? I recommend yes.

16. Should only irreversible questions block, meaning spending, accounts, licences and deletions, with engineering questions never coming to you, and every blocking question on the one page you use? I recommend yes. The pause menu question sat unseen for a day, then two more days on a separate page you never opened.

17. When your words could mean more than one screen, should you get one tap-choice on your review page before work starts? I recommend yes. "Tap for sound" lost an hour and a half to my guess.

18. Should a review card reach you only for creator-facing work, only when its link plays the scene, and never as a repeat? I recommend yes.

19. Should tickets you have on hold send you no cards? I recommend yes.

20. Should there be a limit on cards waiting for you at once? I have no data for the right number. I suggest starting at ten and adjusting.

21. Workers suggest follow-up tickets and my script files and starts them. A third of games tickets came that way, and you rejected one as never asked for. Should they wait for your yes on a daily list? I recommend yes.

22. The app deploys at most once an hour, and not at night. Should an urgent fix take the hourly slot ahead of routine changes? I recommend yes. Without this, the thirty-minute app target does not hold.

23. Later, should we serve a preview copy of the app from the NUC, so checks do not wait for Netlify? I recommend a small test.

24. Should aiur's own builds leave the NUC and run on the PC? I recommend yes.

25. Should the games tests leave the NUC too? Hosted Actions are off for good on the games repo. I recommend keeping them off and on the NUC, and looking again after the per-game work.

26. Watching for a red main branch on core is an aiur feature that is switched off here. Turning it on needs a new GitHub token that can rerun Actions. That is an account matter. I recommend yes.

27. Your rule since the first of November is that the deep code review runs before the pull request opens. Should the pull request open as soon as the focused tests pass, with the review running beside the tests, in the standard lane too? It saves ten to fifteen minutes a ticket. I recommend yes.

28. Rewrite aiur in Rust or TypeScript? I recommend no. Keep Elixir, fix the release path, move ticket state into one small database record, and cap code growth. A one-week test on the PC daemon will show whether the freezes go away without a new language.

29. What may the daily delay-finding job change by itself? I recommend reversible settings inside set bounds. Everything else comes to me as a proposal or a ticket.

30. Should the voice and chat agents record the time and exact words of each ask, so the clock starts when you speak? I recommend yes.

31. Review loop target: ninety minutes from your verdict to the next round, fifteen as the stretch? I recommend yes. The bigger gain is fewer rounds.

32. Should one weekly report on the biggest delay replace most of the hourly narrative? I recommend yes.

33. The untriaged games tickets from your audit on the twenty-sixth still wait on the question you were asked then: queue them, fold them into one ticket, or close them? I recommend one ticket per game, behind launch. I do not recommend a queue that pulls old backlog in by itself.
