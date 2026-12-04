# Monday (kevin-order) status, 2026-12-04

Written by core-ops c23. Core table refreshed 04:12Z by `monday-status.py` (GitHub GraphQL + `git merge-base --is-ancestor` against the deployed SHAs in auto-update.log). Games table by hand. Refreshed 08:05Z by ops c25.

- **Prod (core):** services on **bd3aa15dd** (07:34Z); web still on **e69dd5c82** (05:19Z): the 06:54Z web deploy failed on a missing audio venv (rebuilt 07:07Z), then quiet hours. Web goes out after 13:00Z.
- **"On prod: yes"** means every merged PR of the ticket is an ancestor of both deployed SHAs. Where a row says "verified", someone exercised the change on prod; otherwise it is deploy-level only.
- **Done (closed and fully live): 29 of 47** core rows (08:05Z). #1914, #1965 and #1970 are closed but count only once web deploys.

## What changed since the brief
- **08:05Z (ops c25):** #1914, #1965 and #1970 closed (services live; web waits for 13:00Z). #1940 is paused with hold:executor-measure; the core bump for og#1401 has been in og-merge since 07:55Z, and it also gives #1940 its [B2] number. #1734 host steps are done. #1955 was requeued with exact asks.
- **06:22Z (ops c25):** #1930 and #1890 closed (#1969 merged). #1782 is back to todo: the game-health matrix is still red, and it got a grouped failure list. #1940 is held open on done-when [B2] (149 min last bump; needs a new bump to measure). Nocturnal Vibes installed for #1734. OG #1404/#1405 lead the games kevin-order queue. OG #1259 closed (all PRs merged; Kevin says the torches work on prod).
- **#1931 verified:** `GET https://weaver.makeopen.games/assets/zzz-missing-123.js` returns 404 at 03:08Z (it was 200 text/html at 02:10Z).
- **#1944 is closed but NOT done.** #1951's tile-click fix is live. A manual `gm qa resume-check` against prod at 03:10Z taps the tile, then fails the resume itself on phone and tablet: `selected game did not return within 1 s after 30 s`, elapsedMs null. So `qa-game-play` would still end exit=1.
  - The owner is follow-up **#1955** (WebKit resume frame starvation, filed by the #1944 worker). I took it out of needs-triage/parked and set priority:1, `--todo`, kevin-order position 11.
  - No `qa-game-play` has run since 12-03 18:10Z: the post-deploy hook only plays games when game-path files change, and none of the last three deploys touched them.
- **#1789 verified on prod and closed:** WebKit stills as QA at iPhone and iPad size (`assets-local/review/app/c23-1789/`). No hamburger on the title, no hammer, and Reviews comes first in the hamburger menu with its count.
- **#1940** was in no build queue. Added to kevin-order after #1930.
- **#1914:** PR #1953 went green, then conflicted with main after #1961. A rebase reason is queued, and the worker is running.
- **#1450:** no-op turns. The remaining settlement gap needs an aiur fence; asked PC-Aiur to own it (Khala 03:33Z).
- **Retired `agent:body-fix`** removed from core #1782 #1772 #1732 #1653 #1421 #1334 #340. It was not blocking dispatch (`dispatch_decline=fleet_capacity`).
- **Core cap** back to 5 at 03:10Z (it was 4 for load). Games is at 6.

## Core (its-everdred/open-game-maker), kevin-order
| Ticket | State | PR merged? | On prod? | Notes / blocker / verified how |
|---|---|---|---|---|
| #1876 New Game style choices time out when the catalog cache is cold | closed | yes: #1880 #1889 | yes | — |
| #1883 Games fail to load while the API rebuilds the style catalog (event loo | closed | yes: #1889 #1901 | yes | — |
| #1936 Prod API runs out of heap within an hour; GC pauses stall publishes an | closed | yes: #1948 #1954 #1957 | yes | Closed. Follow-up PR #1957 is live on services and web (cf227d701). |
| #1421 Build the approved menus: settings, Minerals/Gas and admin users | human-review | yes: #1486 #1688 #1735 #1803 #1807 #1817 #1830 #1891 #1899 #1900 #1927 #1950 #1961 | yes | Human-review: Kevin's review card for the round is open. #1961 (review notes) live on services and web 92909adf9. |
| #1450 Editor and bug-report chats start an individual aiur agent conversatio | todo | yes: #1484 #1688 #1735 #1756 #1899 #1903 #1904 #1907 #1927 #1954 #1958 | yes | Todo, waiting for a core slot (5/5) since 04:28Z. Earlier no-op turns: the settlement gap needs an aiur fence (PC-Aiur). |
| #1914 Reviews list: design cleanup, waiting-time pill and dismiss | closed | yes: #1923 #1953 #1958 | partly: not yet in web: #1953 | Closed (done). |
| #1734 Intake: Humble Game Audio Collection (69 GB, 49 packs, downloaded) | in-progress | yes: #1743 #1746 #1776 (open: #1979) | yes | In progress: host steps all done 07:08Z (card pass, 16-bit + Combat Loops DSP, Nocturnal installed); worker validating and staging installs. |
| #1772 Music library: catalogue the missing Abstraction packs, tag every trac | todo | yes: #1818 #1838 #1839 #1871 #1889 #1957 | yes | Waits for a core slot (dispatch_decline=fleet_capacity). Retired agent:body-fix removed 03:24Z; it was not the blocker. |
| #1931 Game links can open a blank app right after a web deploy (API web shel | closed | yes: #1945 | yes | Closed. Verified 03:08Z: prod /assets/<missing>.js returns 404 (was 200 text/html). |
| #1930 Game page is slow on prod: API calls on the frame path take 2-20 s, ga | closed | yes: #1935 #1945 #1954 | yes | Closed 04:14Z (pc:done). |
| #1940 Game publish takes 45-75 min wall time: 27 min of repeated work plus t | in-progress,paused | yes: #1941 #1957 | yes | Paused with hold:executor-measure: only the Executor [B2] bump measurement is left; a bump (bd3aa15dd) is in og-merge since 07:55Z. |
| #1944 Post-deploy play check fails every deploy: resume step can't click the | closed | yes: #1951 | yes | Closed, but not done: the tile click is fixed (#1951 live), yet the resume check fails on resume itself (03:10Z manual run, phone + tablet: selected game did not return within 1 s). Follow-up #1955 owns it (queued priority:1, kevin-order pos 11). |
| #1926 Release boundary flags game asset ids as high-entropy secrets (Restore | closed | yes: #1932 | yes | — |
| #1890 API answers slowly under load after the style fix (authorize and style | closed | yes: #1901 #1917 #1969 | partly: not yet in web: #1969 | Closed: PR #1969 merged 05:46Z (listTracks cache, outbox walk removed). |
| #1898 Review posts from a workspace root are refused: gm review post sends t | closed | yes: #1900 | yes | — |
| #1887 Family members are sent to sign in from the games list (owner-only rou | closed | yes: #1891 #1899 #1904 | yes | — |
| #1879 Assets: permanent ID-based URLs, every asset requires login | closed | yes: #1891 #1899 #1900 #1903 #1904 #1935 | yes | — |
| #1351 New Game form: separate look, camera and setting questions, filtered b | closed | yes: #1801 #1804 #1817 #1862 #1863 #1925 #1963 (open: #1770) | yes | — |
| #1918 Game art with the logo painted in: a manifest setting instead of cutti | closed | yes: #1924 #1927 | yes | — |
| #1906 Usage reconciler retries a cancelled job forever on aiur's usage_unres | closed | yes: #1911 | yes | — |
| #1334 Bug-report capture: game/build, errors, logs and recent screenshots (n | rework | yes: #1443 #1484 #1486 #1512 #1725 #1743 #1759 #1882 #1899 #1962 | yes | ci-wait: PR #1962. |
| #1781 Games list: pills overlay a static centred logo, plays pill beside tit | closed | yes: #1807 #1812 #1815 #1817 #1830 #1864 | yes | — |
| #1780 App stuck on loading bar after switching away and back on the games li | closed | yes: #1801 #1812 #1816 #1817 #1951 | yes | — |
| #1779 Display name at sign-up (editable in Settings) and per-game creator na | closed | yes: #1803 #1819 | yes | — |
| #1788 Drop "2000" from the name and logo; recolor MAKER from green to the ne | closed | yes: #1803 #1807 #1854 | yes | — |
| #1789 Menus: no hamburger on the title screen, hammer menu removed, all revi | closed | yes: #1803 #1854 #1858 #1923 | yes | Closed 03:25Z after prod stills (iPhone/iPad WebKit as QA): no hamburger on title, no hammer, Reviews first in the hamburger with its count. |
| #1782 Production game health failures across Blobs and RestoreBound | human-review | yes: #1799 #1801 #1816 #1845 #1917 | yes | Todo again (c25 06:20Z): #1890 closed, game-health matrix still red 05:00-06:15Z (30 P0 lines: player no-first-frame and tap timeouts, family 401/403 on /me/*); requeued with the grouped failures. |
| #1763 Release gate: email PII rule flags pixel-art sprite strings (blocks Re | closed | yes: #1768 #1775 | yes | — |
| #1420 Build the approved menus: play and edit menu revisions | closed | yes: #1486 #1714 #1735 #1738 #1743 #1759 #1803 #1858 #1875 | yes | — |
| #1773 Prod: catalogue lists nothing (Music tab empty on iPhone); deep-link f | closed | yes: #1817 #1818 #1838 #1871 | yes | — |
| #1730 Game health check: Chromium blocks games-host media (tailnet private a | closed | yes: #1443 #1739 #1743 #1769 | yes | — |
| #1419 Build the approved menus: home and game list, plus the New Game screen | closed | yes: #1718 #1733 #1739 | yes | — |
| #1706 Versions: finish the approved Publish-inside-Versions design | parked | yes: #1643 | yes | Parked, priority 4. |
| #1717 Remove every AI-generated asset button, toggle and badge from the UI ( | closed | yes: #1486 #1742 #1743 | yes | — |
| #1409 Phone performance gate: load and frame time for the app shell and Blob | closed | yes: #1739 #1769 | yes | — |
| #340 Device proof: second load fast on Kevin's iPad and Android | todo | yes: #1750 #1769 | yes | In progress (dispatched ~03:50Z); then needs Kevin's iPad and Android. |
| #1747 Restore revocation-safe client asset caching | parked | yes: #1750 #1769 | yes | Parked. |
| #1414 Minerals/Gas actual usage: charge each user from aiur's per-user usage | parked | yes: #1688 | yes | Parked on purpose: actual-usage charging comes after launch (Kevin D3). |
| #1532 Gas shows percentages in OGM, per-API breakdown; dollar toggle only fo | todo | yes: #1688 | yes | Blocked by #1414 (parked). |
| #1894 Every game shows the OGM menu button (Goblin Cellar has none) | closed | yes: #1891 #1899 | yes | — |
| #1896 gm assets use/search/register parse the 333 MB card index on every cal | todo | yes: #1901 #1935 | yes | Waits for a core slot. |
| #1897 Per-file source cards from the LimeZu backfill have no style family, s | closed | yes: #1913 | yes | — |
| #1915 Review sheet: notes field; Send opens the ticket's conversation and th | closed | yes: #1923 #1961 | yes | Closed. #1961 live on services and web (92909adf9, 03:57Z). |
| #1946 New Game form: centre the titles on every step | closed | yes: #1963 | yes | Closed. PR #1963 merged; live on services and web 92909adf9 (03:57Z). Deploy-level. |
| #1955 Investigate WebKit resume frame starvation under load | in-progress | yes: #1951 #1973 | partly: not yet in services: #1973; web: #1973 | In progress since 06:35Z requeue with exact asks: bisect the games section (13 frames vs 59-166), rAF control so host starvation is inconclusive, optional PC probe. |
| #1970 Pixel-art games always render at an integer scale (SDK helper, gm chec | closed | yes: #1978 | partly: not yet in services: #1978; web: #1978 | Closed (done). Game side og#1405. |
| #1965 Post-deploy catalogue check retries forever on one sha (50 runs, asset | closed | yes: #1973 | partly: not yet in services: #1973; web: #1973 | Closed (done). |

## Games (its-everdred/open-games), kevin-order
Prod for games = the game's last good publish (`scripts/meta/prod-freshness.py` at 03:20Z: every game `ok`, 0 failed publishes since; RestoreBound last good publish 12-03 23:32Z, Goblin Cellar 23:32Z, Blobs 12-04 00:50Z).

| Ticket | State | On prod? | Notes |
|---|---|---|---|
| og#1404 RestoreBound naming: one text field on phones | in progress | no | Kevin 12-04 phone finding; head of games kevin-order (c25). Preference PR core #1968. |
| og#1405 RestoreBound integer pixel scaling (clipped dog/bed) | rework | no | Kevin 12-04 phone finding; games kevin-order pos 1. Core side #1970 (in progress). |
| og#1259 Goblin Cellar torch sound + combat music | closed 06:18Z | yes | All six PRs merged; Kevin: torches work on prod; the stale card was the issue. |
| og#1380 RestoreBound publish can't find interior pack art | closed 02:19Z | yes | PR #1383 superseded by main; RestoreBound publishes clean (closed by the 02:15Z pass). |
| og#433 Compare Blobs merge in the app shell | closed 12-02 | n/a | — |
| og#653 Blobs brighter glossier jelly | open, paused, `hold:blobs-redesign` | no | Held on purpose (Kevin 12-02: no changes to old Blobs visuals; #1253 redesign replaces). |
| og#658 Blobs glowing drop column | open, paused, `hold:blobs-redesign` | no | Same hold. |
| og#290 Blobs backdrops arm A | open, paused (operator) | no | Paused. |
| og#293 Blobs goo motion arm A | open, paused + parked | no | Paused. |
| og#311 Blobs backdrops arm B | open, paused + parked | no | Paused. |
| og#366 Blobs sound round | open, paused, rework | no | Paused. |
| og#1206 Goblin Cellar goblins path through doors | closed 12-03 01:22Z | yes (publish 23:32Z) | Deploy-level. |
| og#1205 Goblin Cellar 15 song suggestions card | closed 12-02 | yes | Deploy-level. |
| og#1259 Goblin Cellar Toxic scydust rights + combat music | human-review | no | Waits on Kevin: card og-1259-r3 on his review page (dec_48a9 duplicate). |
| og#929 Goblin Cellar playable-slice scenarios | closed 12-02 | yes | Deploy-level. |
| og#1011 RestoreBound better 2D pack | closed 12-03 19:31Z | yes (publish 23:32Z) | Deploy-level. |
| og#1012 RestoreBound gameplay polish | todo | partly (PR #1381 merged, published) | It sat behind a build-queue "held" item state; I ran `queue release 1012` at 03:42Z. Games-ops c24 sent it prod stills at 03:13Z and asked it to post its round. |
| og#930 RestoreBound playable-slice scenarios | closed 12-02 | yes | Deploy-level. |
