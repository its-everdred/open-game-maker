# Ops root causes: scope (Kevin, 2026-11-29)

Ask: review the meta logs and the persistent failures (stale code, hung processes, agents on finished tickets, work lost to context windows, stuck periods), deep-research root causes and better solutions, then DRY, refactor, simplify and reduce code.

Split (Kevin, 2026-11-29 ~07:00Z): "separate solutions as critical to speed up development before the monday launch and then start allocation 20% resources for the rest after the launch".
- **Tier 1, before Monday 09:00 PT:** only fixes that speed up delivery of the launch work now: small, low-risk, and they remove a blocker or a wait.
- **Tier 2, after launch:** the structural refactor, staffed at 20% of fleet capacity (a standing lane or a slot share), the rest staying on product work.
