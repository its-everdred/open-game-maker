# Offline API heap replay

Run this only against a standalone SQLite backup and a copied assets tree, never a live API or live database. The assets tree must contain no symlinks. Supply an existing listed game's slug and a valid build archive for that game. The archive is replayed into scratch storage; the script records synthetic passing build checks and replaces the commit service with a local stub. After the baseline snapshot, the selected scratch branch's previous-build pointer is cleared because prior game build files are not copied. No real publish is made.

Build the API and install its locked dependencies first. Create a private parent directory for the output, with enough free disk space for a second copy of the inputs and two heap snapshots. The output directory itself must not exist. Run the command on the host in the heavy slice:

```sh
systemd-run --user --machine=orangekid@.host --scope --slice=ogm-heavy.slice --quiet -- node services/api/scripts/heap-profile.mjs --database=/absolute/path/to/backup.sqlite3 --assets=/absolute/path/to/copied-assets --archive=/absolute/path/to/game.tar.gz --game=GAME_SLUG --output=/absolute/path/to/private-parent/replay
```

The replay creates a private writable copy of both inputs, runs the built API with a read-only root and an isolated network namespace, and captures a snapshot after catalogue warm-up and another after one isolated publish. The two `retainers-*.json` files list the largest object dominators by retained bytes; retained sizes overlap when one listed object dominates another. `measurements.jsonl` reports post-GC heap usage. Snapshot parsing can itself use multiple gigabytes of memory. If available host memory falls below 8 GiB during capture or analysis, the script stops; retry only after sufficient capacity is available.

Snapshots, database copies, logs, and summaries can contain private production data. Keep the output directory private and do not attach its contents to a public issue or pull request.
