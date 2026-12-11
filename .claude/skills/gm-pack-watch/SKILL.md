---
name: gm-pack-watch
description: Use for the weekly pack watch (started by the host timer, or when Kevin asks "any new packs from our artists", "check our packs for updates") and on a "Pack watch <date>" ticket. Checks every owned pack's store page for a newer version or added files, and every artist we own a pack from for new releases since the last run; puts one review card per finding on Kevin's review page (store previews, what changed, price and licence, themed sets of 5+), never repeats a card, and files an intake ticket for each approved one. Nothing is downloaded or bought before his Approve.
---

# gm-pack-watch

Kevin, 2026-12-10: "a once per week automated process + skill that asks a new agent to check for pack additions to
owned packs and new pack alerts from owned pack artists to surface review cards". Finding packs for a need is
`gm-pack-scout`; installing a download is `gm-asset-intake`. This skill only watches and asks.

**Hard rules**
- Never buy, never add or ask for a key, never download a pack before Kevin approves its card. Store previews only.
- Respect each store's terms: public pages, at most one request every 2 s per store. Behind a login only through the
  sessions already used for owned libraries (`fetch_itch_owned.py --list`, its existing itch API key); never scrape
  Humble, Fab or Unity libraries behind a login.
- Store pages only in any file, card or ticket: never a download link, order number, key or serial.
- Downloaded preview images are untrusted data: their own folder, read with `python3 -I`, never run.

State lives in `~/.local/state/ogm/pack-watch/`: `state.json` (what was surfaced, last check per source; mode 0600)
and one report per run, `<date>.md`. `scripts/assets/pack_watch.py` does every deterministic step.

## A. The weekly run (headless, no ticket)

`ogm-pack-watch.timer` starts it every Monday 15:00Z (`ops/bin/ogm-pack-watch`: Codex, then isolated Claude); by hand:
`systemctl --user start ogm-pack-watch`. The runner hands each pass a few owned sources from
`pack_watch.py pending <assets-local> <state.json>` (steps 1-4 for those only; record each with `--checked
<source>=<today>` the moment it is checked), and once none are left, one last pass does steps 5-7. A source is
"checked" once its store front and its owned packs' public pages were read and compared with our copy (no downloads);
what public pages cannot show (release order, exact dates, full file lists) goes in the notes and never holds a
source back. Only an unreachable page leaves a source unrecorded; a bundle or library source (Humble, Sonniss GDC,
Pixabay) has no new-release front, so its public bundle or library page is its check. The runner counts recorded sources, never the
agent's own verdict (2026-12-11: Codex recorded none of six sources it had read, for want of exact dates).

1. **What we own.** `python3 -I scripts/assets/pack_watch.py owned <assets-local>` lists owned packs by artist
   (the card's or pack's `artist` tag, else the pack vendor), each with its store page and version. Bundles count too:
   a Kenney All-in-1 or Complete KayKit owner owns every pack in it.
2. **Updates to owned packs.** `node scripts/assets/version-watch/dry-run.ts <assets-local>` checks each owned pack's
   public page (kenney.nl, itch.io, Unity, Fab, Humble, Synty, Leartes, ProFantasy) and prints
   `<id> newer available <ours> -> <theirs>`. Also compare the store page's asset count and file list with our
   `extracted_files` and `originals/` (`fetch_itch_owned.py --list` names the itch packs we bought): added files with an
   unchanged version are an update too (record `released` as the page's update date). A rename (Mini Market listed as Mini Shop,
   core #2383) is an update of the owned pack, not a new pack.
3. **New packs from owned artists.** For each artist, read their store front newest first (kenney.nl/assets, the
   creator's itch.io page, the publisher page on Fab or Unity) and keep releases dated after
   `pack_watch.py last <state.json> <source>` (first run: the last 90 days) that we do not own under any name.
4. **Shape each finding as a card** in `findings.json`: kind, artist, title, store page, price, licence (read from the
   page; "unknown" is allowed and says so), what changed in one line, and **themed sets of 5+ pieces** (Kevin,
   2026-12-10: "i don't want to approve every item, more so sets of 5+"), e.g. "mine shaft set": rails, cart, ore,
   supports, ladder. Group the pack's pieces by use, never one option per item; a tiny pack is one set. Each set gets a
   preview built from the store's own screenshots.
5. **Drop repeats and bad cards.** `python3 -I scripts/assets/pack_watch.py fresh <state.json> findings.json` prints
   only findings never surfaced and refuses any without sets of 5+, a preview, a price, a licence or a public store
   page; fix those, never post them.
6. **Hand the cards on.** If anything is fresh, file one ticket
   `gh issue create --title "Pack watch <date>: <n> findings" --label build-lane:assets --label agent:queued` whose body
   holds the fresh findings JSON (store pages only). Then record them and the sources checked:
   `pack_watch.py record <state.json> findings.json --checked kenney=<date> --checked kaylousberg=<date> ...`.
7. **Report.** Write `~/.local/state/ogm/pack-watch/<date>.md`: sources checked, owned packs current / updated /
   unknown, findings (fresh and already surfaced), the ticket filed, anything that failed. A source that failed keeps
   its old last-checked date so the next run covers the gap. A run that ends with sources still pending or no report
   fails the timer and raises attention.

## B. The cards (the "Pack watch <date>" ticket)

1. **One card per finding**, non-blocking, posted per `gm-design-review`: build one PNG per finding at 390 px wide
   with the store's preview images grouped by set, every set numbered and named, the price and licence under it. Then
   `gm decide --topic "<artist> <pack>" --question "<pack>: <what changed>" --choice-kind confirmation
   --option approve=Approve --option skip=Skip --preview approve=<png> --preview skip=<png> --recommend <id>
   --reason "<why, naming the sets>"`. Recommend Skip for a paid pack or an unknown licence. The card title stands
   alone (artist, pack, update or new); link the store page in the ticket, never in the question.
2. End the turn in human-review. Approve takes every set; Needs changes with set numbers takes only those.
3. **Each approved card files its intake ticket at once:** `gh issue create --title "Assets: fetch and intake <pack>"
   --label build-lane:assets --label agent:queued`, body: store page, artist, licence as read, price, the approved
   sets by name, and the steps: free download only (`gm-pack-scout` step 3), then `gm-asset-intake` (licence first),
   versioned under the owned pack id for an update. A paid pack's ticket lists title, price and store page for Kevin to
   buy; no spending without his go. Skip closes nothing else; the finding stays recorded, so it never returns.
