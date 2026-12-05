# Design-parity host patch

Merge gate for core #2064. `og-design-parity.sh` runs after og-local-ci's build steps. A game whose
`review/decisions.json` names no design `source` exits at once, with no gm call. For a designed game it runs
`gm design changed <base>` from the stack gm, then `gm design parity --game <g> --screen <s> --dist dist` for each
touched screen. A failure makes the PR red unless Kevin picked "Ship as is" for the PR's closing ticket on the review
page. The relay records that pick in `design-overrides.jsonl` in its private state directory.

Install after this change merges, once `$HOME/ogm-stack` is rebuilt with `gm design changed` and `gm design parity`,
and while neither `og-merge.sh` nor `og-batch.sh` is running. From a copy of the executor directory, copy
`og-design-parity.sh` alongside `og-local-ci.sh` and apply `og-design-parity.patch` with `patch --fuzz=0 -p0`. The
patch's only context is the blank-build gate line, so it applies with or without `og-check-manifests.patch`. Run
`bash -n` and `shellcheck -S error` on both scripts, then rename them into place. If the review-page state directory
is not `~/.local/state/ogm/review`, set `OGM_DESIGN_OVERRIDES` to its `design-overrides.jsonl` in the host-steps
environment. The gate fails closed for designed games when the stack gm lacks either command. Other games are not
affected.

Check: `ops/test/design-parity.sh`. On the host, a Blobs PR that changes a designed screen's file off its design must
fail og-ci at `== blobs design-parity <screen> FAILED`; the matching on-design PR passes.
