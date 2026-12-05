# Offline API heap replay

Run this only against a standalone SQLite backup and a copied assets tree, never a live API or live database. The assets tree must contain no symlinks. Supply an existing listed game's slug and a valid build archive for that game. The archive is replayed into scratch storage; the script records synthetic passing build checks and replaces the commit service with a local stub. After the baseline snapshot, the selected scratch branch's previous-build pointer is cleared because prior game build files are not copied. No real publish is made.

Build the API and install its locked dependencies first. Create a private parent directory for the output, with enough free disk space for a second copy of the inputs. The output directory itself must not exist. Run the command on the host in the heavy slice:

```sh
systemd-run --user --machine="${USER}@.host" --scope --slice=ogm-heavy.slice --quiet -- node services/api/scripts/heap-profile.mjs --database=/absolute/path/to/backup.sqlite3 --assets=/absolute/path/to/copied-assets --archive=/absolute/path/to/game.tar.gz --game=GAME_SLUG --output=/absolute/path/to/private-parent/replay
```

The replay creates a private writable copy of both inputs (`cp -a`, which keeps mtimes), runs the built API with a read-only root and an isolated network namespace, and samples live heap allocations from API start. It waits up to 120 minutes for the catalogue to warm up, then captures once after warm-up and again after one isolated publish. Each capture forces a full GC, appends post-GC `process.memoryUsage()` and per-space heap usage to `measurements.jsonl`, then writes a sampling profile `heap-N.heapprofile` (loadable in Chrome DevTools). The two `retainers-N.json` files list the 30 allocation sites holding the most live bytes, each with its call stack; byte counts are sampled estimates. Full heap snapshots are not taken: one needs about the heap's size again in free memory. If available host memory falls below 8 GiB during the run, the script stops; retry only after sufficient capacity is available.

Profiles, database copies, logs, and summaries can contain private production data. Keep the output directory private and do not attach its contents to a public issue or pull request.
