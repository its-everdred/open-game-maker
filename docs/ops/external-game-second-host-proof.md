# External game second-host proof

This procedure records the reuse gate for a **real supported catalog entry**. It is not complete until an operator
has run it and attached the evidence below to #1390. The synthetic
[release and rollback test](external-game-release-proof.md) exercises one fixture and cannot prove catalog reuse,
gameplay, saving or chat editing.

## Before starting

- A supported entry must have a verified upstream revision, released shim, install recipe and declared capabilities.
  Record the catalog revision, entry ID, upstream commit, shim release, recipe version and OGM version. Use the same
  supported combination on both instances; a research candidate or an unreleased integration is not a supported entry.
- Use two independently configured OGM instances on separate hosts, with separate databases, storage and game
  checkouts. The second instance must start clean: do not copy the first instance's installed game, edited fork,
  private configuration or build output to it. Use authorized accounts and a game whose source and assets are
  licensed for this exercise. Keep the proof private unless publication has separately been authorized.
- Prepare two independently editable forks of the same upstream, one per instance, through the released install
  flow. Preserve upstream history and the game's own build tools. The operator needs the supported devices and
  controls, a working save path and access to chat, draft preview and releases on both instances.
- Keep evidence in an access-controlled location. Record stable identifiers, versions, results and sanitized
  screenshots or logs; do not put tokens, download links, private assets, save contents or host paths in the repo,
  issue or PR. Note the operator and date, and retain the two last-good build IDs for the update checks.

If any prerequisite is missing, mark the proof **blocked**, name the missing prerequisite and leave #1390 open.
Do not manufacture a catalog entry or substitute a synthetic game to make the proof pass.

## Install and compare

1. On instance A, select the released entry and follow its published install recipe. Record the installer/recipe
   version, fork identity, full installed commit, resulting build and release IDs, and any installation changes.
   Repeat from the catalog on clean instance B, creating its own fork and recording the same facts. Capture the
   install logs and check that each Games list contains its own installation.
2. In each fork, verify the selected upstream commit is in its history, for example with
   `git merge-base --is-ancestor <upstream-commit> <installed-commit>`, and record the result. Compare the two fork
   identities and installation records: they must be separate repositories and must both use the same pinned
   upstream, recipe and released shim. Verify the installation changes match the released recipe; no operator-written
   adapter code or copied integration from instance A is allowed on instance B. Record any differences and their
   origin. A shared checkout, unrecorded patch or newly written adapter is a failure of reuse.
3. Independently build each fork using its documented toolchain without a sibling checkout. Record each command,
   result and source commit. Confirm the released build opens from that instance's Games list. Record the artifact
   digest or build ID and the devices and browsers actually used.

## Exercise both installations

4. On each instance, play the real game and exercise its advertised controls, pause/resume and other advertised
   lifecycle behavior. Create a recognizable save, leave and reopen the game, then load it and verify the same
   progress. Record the actions, observed results, device, browser and build ID. A launch screen or downloaded
   artifact alone does not count as play or save evidence.
5. On instance B, request a small, recognizable gameplay change through OGM chat. Inspect the resulting diff and
   confirm it changes the original game source in B's fork, not the upstream repository, A's fork or only an OGM
   wrapper. Open the matching draft preview and demonstrate the change. Record the request, changed source paths,
   branch/commit, preview build and observed result. Confirm A's fork and published game remain unchanged.
6. Publish the reviewed change through B's normal release flow and open it from B's Games list. Record the published
   commit, build and release IDs, and verify the change is present. Recheck A's last-good build. Follow the separate
   [release proof](external-game-release-proof.md) when verifying failed publish and rollback behavior.

## Update without losing local work

7. With B's chat edit committed and its last-good release available, use the supported update flow to stage a newer
   upstream revision and a newer released shim. Record old and new pins, the update commands or UI actions, and the
   resulting commit and diff. If the supported flow updates them separately, exercise both updates in sequence.
   If the first update conflicts, test the other from a separate checkout of B's last-good commit. Do not silently
   edit adapter code or force a conflict to make an update succeed.
8. For a clean update, verify B's local change remains in the original source, build and play the updated game,
   reload its save where compatible, and publish and open the updated release. Record the evidence and verify A is
   unchanged. Alternatively, if the update conflicts, capture the explicit conflict and affected paths, confirm
   B's local change and last-good release remain intact, and reopen that release from Games. An unexplained failure,
   overwritten local work or unavailable last-good release is not a pass.

If no newer upstream or shim release exists, record that limitation as **blocked**; do not claim the corresponding
update passed. The clean-update and explicit-conflict outcomes are alternatives, but both upstream and shim update
paths need an observed result. Record any advertised capability that could not be exercised as a blocker.

## Evidence to attach

Record the operator, date and restricted evidence location, then report each row as **pass**, **fail** or **blocked**
with links to sanitized evidence and the relevant IDs. A passing row requires an observation, not just a planned step.

| Check | Required evidence |
| --- | --- |
| Pins and rights | Catalog revision and entry, upstream commit, shim and recipe releases, OGM version, rights basis |
| Independent installs | Instance and fork identities, install logs, source commits, build/release IDs, integration comparison |
| Standalone builds | Command and result for each fork, without a sibling checkout |
| Play and save | Actions, devices, browsers, build IDs, save/reload and lifecycle results on both instances |
| Chat and preview | B's request, original source diff and commit, preview build, observed change, A unchanged |
| Publish | B's published commit, build/release IDs, observed change, A's last-good build unchanged |
| Upstream and shim updates | Old/new pins and outcomes for both paths, preserved local edit or explicit conflict, last-good build |

Only mark the overall proof passed when every row passes. Otherwise leave the ticket open and identify the exact
failed or blocked step and its owner.
