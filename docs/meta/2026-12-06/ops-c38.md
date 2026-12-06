# ops c38 (2026-12-06, 19:00Z to ~21:00Z)

## 19:03Z start
- Loop: ~/.local/state/ogm/scratch/c38-loop.sh (state c38-state/, copied from c37-state). Lane end 21:00Z. REWORK-BOUNCE now skips workpad comments (`select(.body|test("Agent Workpad")|not)`). Added: og-merge 1512 terminal marker; host-steps re-exec, script errors and gate-rerun lines.
- host-steps re-exec'd c37's bake-off skip at 18:42:30Z (host-steps.log).
- og#1505: c37's 18:56Z comment edited: PR #1510 was already a draft; nothing was changed.
- Ledger (ticket-ledger.py): no STUCK lines.
- aiur b647ed64a (SAFE since 18:27Z): no build yet because auto-update's last pass ran update_aiur at ~18:19Z, before SAFE was written. Its next pass (~19:20Z) starts the build (~1.5 h), so the swap lands near 21:00Z or after.
- Disk: / 494 GB free at 19:02Z (500 at 18:06Z: 6 GB in the hour).
- **Gate-rerun rule (item 4)** in host-steps.sh (backup scratch/host-steps.pre-c38.sh; new file + chmod --reference + mv; re-exec'd 19:02:28Z): when an open, ready PR's done key exists at its current head, host-steps reads the last batch segment for that head in og-merge-<pr>.log; red on design-parity → `gatered:<pr>@<sha>@<gate>` (gate = ~/ogm-stack gm-cli commit + og-design-parity.sh md5), else `notgate:`. When the gate stamp changes, the PR joins the next batch once (`regate:` key written only when the batch starts, so a held PR or a pending swap keeps it). Seeds at the current gate c193fcf2d-5969364b, so #1463/#1480 (red under this gate) don't rerun now.
