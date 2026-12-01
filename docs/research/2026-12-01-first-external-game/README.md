# First external game: The House of Loki (research spike, 2026-12-01)

Kevin (2026-12-01): "uploaded a new game to gdrive / games folder. research spike to determine work to make this our first external supported game. we would need to make all OGM overlays, menu, pause, controller etc work for it and basic editor mode settings."

## 1. What arrived

- **Drop:** Drive watch folder `OGM Assets` / `Games` / `House-of-Loki-Integration-fa54ec9.zip` (10 MB, 1,125 files). drive-sync settled it at 17:24Z and placed it in `assets-local/inbox/quarantine/20261201-172402-games-1Ue0SiD5/`. Integrity checks passed. The research copy was unpacked, with no exec bits, into `extracted/` in the same folder. Nothing in it has been run.
- **What it is:** *The House of Loki*, a Game Boy Advance roguelike written in C++ with [Butano](https://github.com/GValiente/butano). The loop is slot machine → combat rooms → merchant across a few dungeon floors, with bosses, a leaderboard, a Ragnarok difficulty unlocked by a "casino floor key", and cheats (god mode, max stats, bosses only, auto-aim, start floor). The source is about 15k lines in `butano/src`, organised as `core/` (portable logic), `game/`, `platform/` and `scenes/`.
- **How it runs on the web:** `web/` is the author's React + Vite shell. It runs the unchanged ROM in [mGBA WebAssembly](https://www.npmjs.com/package/@thenick775/mgba-wasm) (`@thenick775/mgba-wasm` 2.4.1, MPL-2.0). It has its own landing page, toolbar (Menu / Saves / Settings / Pause / Fullscreen), touch pad, key rebinding, volume, a "rotate your phone" gate, SRAM autosave to IndexedDB, and four save-state slots in localStorage.
- **What is missing:** the archive is a source handoff (`INTEGRATION.md`), not a build. There is no ROM, no `node_modules`, no saves and no git history. The ROM must be built with devkitARM. The author's scripts are Windows-only (`build.bat` maps the folder to `B:`), but the `Makefile` is plain Butano, so a Linux build in the `devkitpro/devkitarm` Docker image should work. Docker is installed on the NUC; devkitPro is not.
- **Hard runtime requirement:** this mGBA build uses threads. It needs `SharedArrayBuffer`, which needs `crossOriginIsolated` (COOP `same-origin` + COEP `require-corp`). `web/src/emulator/isolation.ts` refuses to start without it.
- **Display and input:** 240×160 at 60 fps, landscape only. The game reads only the GBA keypad: d-pad, A shoot/confirm, B bomb/back, L dash, R respin/secondary, START and SELECT. Both START and SELECT open the in-game pause, which is also the inventory and run-stats screen and holds music and SFX volume.
- **Save:** battery SRAM, layout "DSM1" (magic `0x44534D31`, version 6, no checksum). Documented offsets hold the settings: `start_floor` 214, `audio_muted` 215, `music_vol` 216, `sfx_vol` 217, `auto_aim` 218, `run_cheats` 219, `god_mode` 220, `max_stats` 221, `bosses_only` 222, `casino_key` 223, `difficulty` 224. Byte 227 is a hook the author reserved for the web shell (keyboard hint labels). The ROM's `flagged()` currently returns false, so the hook does nothing yet.

### Licence and provenance (unresolved; Kevin must confirm)

- **Who made it:** the game is not Kevin's. The build script looks for Python under `C:/Users/Adam/...`, so the author is "Adam", and the archive is laid out as an integration handoff to us.
- **Game licence:** none. There is no LICENSE for the game code or art, so by default all rights are reserved.
- **Third-party parts:** all permissive, with notices included.
  - Butano: zlib.
  - Its `hw/3rd_party` libraries: aas, agbabi, maxmod, libtonc, gba-link-connection, posprintf and others, each with its licence file.
  - mGBA WASM: MPL-2.0. We must keep its notice and point to its source.
- **Music:** `assets/music/Smallest_Tower.mp3` is converted to the dungeon `.mod` tracks. Its source is unknown.
- **Art:** the 80 source sprites carry no credits.
- **Needed before anything is built or hosted:** Adam's written OK for OGM to host and modify the game privately (family audience), plus where the music came from. Until then the tickets below are filed **on hold** (`file-ticket.sh --hold`: no `agent:todo`, nothing dispatches).

### Relation to the parked external-games series

- **The 11-26 hold:** Kevin parked external games as research-only on 2026-11-26 (core issues #1376 to #1391, the "Ext games" card on the queue board). Today's request is Kevin's explicit ask for one game, so this spike plans that game only. The IMP series stays parked.
- **Conflict: where the game lives.** The 11-26 direction (`docs/research/2026-11-26-armor-voice-external-games/context-dump.md` §5) is one editable fork per external game outside open-games, with packaged, versioned shims. That needs "source root outside `games/<slug>`" support (core #1378), which is not built.
- **What I picked:** this game comes as a zip with no upstream repo, so I put it in open-games under `games/house-of-loki/`. The upstream snapshot is pinned (commit fa54ec9, like RestoreBound's `source.json`), and the adapter is written so it can later be pulled out as the packaged GBA shim (#1384).
- **Why:** it works with today's `gm games register`, publishing and the games CI. The fork route needs #1378 first.
- **Flagged for cleanup:** the IMP-01/IMP-07 tickets should cite this game as the first real case when they are unparked.

## 2. How OGM integrates a game (the contract an adapter must meet)

Full map in the core source under `~/ogm-stack` (212421b17). The parts that matter here:

- **Bridge:**
  - The game posts `hello` to the parent and gets a `MessagePort`. It must send `ready` within 30 s with protocol 1 and a manifest that passes `readyManifestSchema` (a bad manifest is dropped silently and the game times out).
  - Its first frame must arrive within 20 s. The games host's injected frame observer (`frameObserver=2`) reports the first canvas draw for non-SDK canvases.
  - Code: `packages/iframe-bridge`, `packages/contracts/src/bridge.ts`, `packages/sdk/src/core/boot.ts`.
- **Wrapping an external game:** RestoreBound is the existing pattern. It boots `@gm/sdk` headless with a stub `GameModule` (pause, resume, dispose, applyDesign, serialize, restore), loads the original code unmodified, and maps host messages onto engine globals.
- **Messages the adapter receives:**
  - `lifecycle.pause|resume` (OGM menu, away-pause);
  - `input.frame` (semantic actions from touch and gamepad, never synthetic keys);
  - `settings` (mute, volume, musicVolume, gameOptions, keyboardBindings);
  - `viewport` (w, h, dpr, safe insets);
  - `save.restore`, `design.apply` and `editor.action`.
- **Messages the adapter sends:** `ready`, `load.progress`, `save.write`, `host.controls`, `host.back` and `error`.
- **Controls (core #1394 / PR #1440):** OGM is the only controller layer. The manifest declares `inputs.actions`, `controls` sets (`dpad` layout plus buttons with icons) and `touchGroups`; the host draws the touch pad and polls gamepads. `inputs.touch: "self"` now fails `ready`. The keyboard stays inside the frame via `controlBindings`, and Escape is reserved for the host.
- **Edit mode (core #1472 / PR #1696):** `manifest.controls` (ControlDecl: id, label, JSON-pointer path, widget, default) and `editorPanels` (tuning, with actions). Edits arrive as `design.apply`; the game returns `live` or `restart-scene`. Player-facing options go in `manifest.gameOptions` and arrive in `settings.gameOptions`.
- **Games host:**
  - Published `/g/` frames run sandboxed with `allow-same-origin`, so storage works. Draft, preview and live frames (`/d/`, `/p/`, `/l/`) have an opaque origin, so no IndexedDB or localStorage.
  - CSP is `script-src 'self' 'wasm-unsafe-eval'` and `connect-src 'self' blob: data:` (no CDNs, no inline scripts).
  - It sends COOP `same-origin` but **no COEP**. The frame's `allow` is `autoplay *; fullscreen *; gamepad *`, with **no `cross-origin-isolated`**, and the app (weaver.makeopen.games) is not cross-origin isolated either.
- **Version gap:** open-games vendors core at b0fbeba0c, 98 commits behind and without #1440 or #1696. The controls and edit-mode tickets need a core bump in open-games first (auto-update makes these).

## 3. Gap table

Approach throughout: a thin OGM adapter page boots the **unmodified ROM** in mGBA. The author's React shell (`web/`) is not used: every piece of its chrome duplicates an OGM surface, and Kevin's rules (#1394, #1700) forbid a game drawing its own controls or pause. Only its emulator glue (`emulator/*.ts`, about 300 lines) is reused. **No ROM edit is needed for any row.**

| OGM surface | Game today | OGM needs | Approach |
|---|---|---|---|
| Boot in the OGM frame | React landing page, then "Click to start" | `ready` ≤30 s, first frame ≤20 s, no inline JS, assets same-origin | The adapter boots the SDK with a stub GameModule (RestoreBound pattern), fetches the ROM and mGBA from the build, starts on `hello`, and sends `load.progress` while the WASM loads |
| **Threads / SharedArrayBuffer** | Requires `crossOriginIsolated` | Must run in the existing sandboxed frame on iPhone Safari | **The biggest risk.** Preferred: a single-threaded mGBA WASM build (or the libretro mGBA core as used by EmulatorJS; GBA emulation is light enough for one thread on an iPhone). Fallback: make game frames cross-origin isolated (games host sends COEP, frame `allow` gets `cross-origin-isolated`, and the app's play route gets COOP+COEP). That fallback is an app-wide change with a large blast radius: every cross-origin resource in the app needs CORP, and COOP breaks sign-in popups. Ticket 1 decides with evidence |
| Overlays and HUD (hamburger, back) | Own toolbar: ← Menu, Saves, Settings, Pause, Fullscreen, Touch toggle | The OGM Menu button only; no game chrome | Drop the toolbar. The OGM hamburger stays visible (no `host.pause.visible:false`). No `host.back` is needed: the game's own back is B inside its menus |
| Shared pause (#1700) | Own pause overlay in the shell; START/SELECT open the in-ROM pause, which is also the inventory | One OGM pause for every game; stays paused after an app switch | `lifecycle.pause` → `module.pauseGame()` + `pauseAudio()`; `resume` → `resumeGame()` + `resumeAudio()`. This freezes the whole console, so it is a true pause. The in-ROM START screen stays, because it is the inventory and run stats, not just a pause. Kevin decision D2 |
| Menu | Landing page | The OGM game page and catalogue | Not used. The ROM's title screen (new run, options, leaderboard) is the game's own menu, which is fine |
| Controller: touch | Own d-pad / A / B / L / R / START / SELECT buttons with letters | Host-drawn pad from the manifest; icons, never letters | Manifest `inputs`: actions `up/down/left/right/a/b/l/r/start/select` as buttons; `gameplay` set: `dpad` layout + shoot (A), bomb (B), dash (L), respin (R) icons, and START as an "inventory" icon; a `menu` set for the title screen. `input.frame` edges → `module.buttonPress/buttonUnpress` (mGBA's own API, no synthetic keys) |
| Controller: gamepad | mGBA's SDL gamepad inside the frame | Host polls the gamepad and sends actions | Turn off mGBA's own gamepad input (`toggleInput(false)` is already called) and take gamepad input only from `input.frame`. Host confirm→A and back→B already match the GBA |
| Controller: keyboard | Rebindable via mGBA `bindKey`; arrows, X, Z, A, S, Enter, Backspace | `manifest.controlBindings` + the shared rebinding menu; Escape reserved | Declare the author's defaults as `controlBindings`. `settings.keyboardBindings` → `bindKey`. Escape is never bound (today it toggles the shell's pause) |
| Audio | mGBA SDL audio; volume 0–2 and mute in shell settings; music/SFX % in the ROM | `settings.mute/volume/musicVolume`; pause on background; iPhone audio | `module.setVolume(mute ? 0 : volume)`. Leave the in-ROM music/SFX mix alone (or set it in edit mode). **Risk:** on iPhone the host mirrors the frame's WebAudio graph (`audioOutput=host`), and worklets and script processors stay silent. Emscripten SDL audio uses one of those, so ticket 3 must prove sound on the iPhone and may need a per-game "frame-owned audio" manifest flag in core |
| Save and resume | SRAM autosaved to IndexedDB (IDBFS), plus 4 save-state slots in localStorage, plus .sav import/export | `saves:true`, `save.write` / `save.restore`; no frame storage (draft frames have an opaque origin) | SRAM (32 KB) is the save. On `saveDataUpdatedCallback`, read `module.getSave()` and send `save.write` (base64, schema v1; ~43 KB, under the 256 KiB message cap). On `save.restore`, write the bytes to `module.saveName` before `loadGame`. The ROM already auto-resumes mid-run sessions from SRAM (`sanitize_on_boot`). Save states and .sav import/export are dropped for now (`manualSaveSlots` later if Kevin wants them) |
| Fullscreen, safe areas, scaling | Integer scale; requests fullscreen and landscape lock itself; "rotate your phone" gate | `viewport` messages + `manifest.presentation`; the host owns orientation and fullscreen | Integer-scale the 240×160 canvas into `viewport` minus safe insets and the host touch groups (pixelated, never stretched). `presentation.orientation: landscape`. No requestFullscreen and no rotate gate of our own |
| iPhone Safari boot | Untested; needs SAB | Boots for Kevin as owner in the signed-in prod app (#1619, #1629) | Acceptance for ticket 1 is Kevin's iPhone, not Chromium QA. Also check WASM memory (mGBA ~32 MB) and that the ROM loads in an opaque-origin draft frame |
| Publishing to the games host | Static Vite build; Netlify/itch headers | `gm publish`: `dist/index.html`, `manifest.json`, `design/design.json`, `credits.json`, relative base, CSP pass; no binaries in git | `games/house-of-loki/` in open-games. The upstream snapshot sits under `upstream/` untouched. The ROM is built by a script in the pinned `devkitpro/devkitarm` Docker image (heavy slice, sha256 recorded), and the ROM and `mgba.wasm` go through `assets.lock.json` blobs like other binaries. Register with `gm games register house-of-loki` |
| Catalogue card and thumbnail | Title screen art in `main_menu_bg.bmp`; no logo | `title`, `description` ≤160, `genres`, `tags`, `logo`, `media/thumbnail.png`, loading images, trailer later | Thumbnail and loading images from integer-scaled title-screen and combat captures (never stretched; aspect sets per core #1071). Title "The House of Loki". Credits name Adam, Butano (zlib), mGBA (MPL-2.0 with source link) and the music source |
| Edit mode basics | Title-screen Options: difficulty (Ragnarok after key), cheats, start floor; pause menu: music/SFX % | `manifest.controls` + an `editorPanels` tuning panel; `design.apply` → `restart-scene` | No ROM change: the adapter writes the documented SRAM bytes, then resets the core. Expose: difficulty (normal/Ragnarok, setting the casino key), start floor (1–max), auto-aim (off/homing/auto-orient), god mode, max stats, bosses only, music %, SFX %, and emulation speed (1×/1.5×/2×, if the core exposes fast-forward). Actions: "New run" (reset core), "Clear save" (blank SRAM). With a fresh SRAM (no magic) the adapter writes the header first. Each value is checked against the SRAM layout version (6) and refused on a mismatch. Game constants (enemy stats, loot tables) are compiled into the ROM and are out of scope until Adam's source is ours to rebuild per edit |

## 4. Risks

1. **SharedArrayBuffer.** If no single-threaded GBA core runs well on Kevin's iPhone, the only path is cross-origin isolation of the app's play route. That touches sign-in, fonts, images and every other embed, and is a core project of its own. Ticket 1 measures this before anything else is built on it.
2. **iPhone audio.** The host's audio mirror can't hear worklets or script processors, and Emscripten SDL audio uses them. We may need a core manifest flag for frame-owned audio.
3. **Licence.** No game licence and an unknown music source. Hosting needs Adam's OK (Kevin D1).
4. **ROM toolchain.** The Windows-only build scripts need a Linux path. If the Docker build's ROM differs from Adam's (different devkitARM version), behaviour can differ. Pin the image digest and ask Adam for his ROM's sha256.
5. **The SRAM layout is an undocumented contract.** Edit-mode settings depend on the byte offsets in `save.cpp`. A new upstream drop can move them, so the adapter checks the version byte and turns the panel off on a mismatch.
6. **Core version gap.** open-games' vendored core lacks #1440 and #1696; the controls and edit tickets wait for the core bump.
7. **Two pause screens.** The in-ROM START screen looks like a pause menu. If Kevin reads it as a second pause (his #1700 complaint), the only fix is a ROM edit (Adam's code) or renaming START to "inventory" in the pad.

## 5. Build order

All tickets are in Open-Games with `game:house-of-loki`, priority:2, and are filed **on hold** until Kevin confirms D1 (and the priority versus the post-Monday queue). Each acceptance check runs on Kevin's iPhone in the signed-in prod app unless it says otherwise.

1. **Adapter and boot proof** (OG #1270) (no dependencies).
   - **Scope:**
     - `games/house-of-loki/` with the upstream snapshot fa54ec9 under `upstream/`, untouched, plus `source.json` with its hashes.
     - A Docker devkitARM ROM build script (heavy slice).
     - ROM and emulator as blobs.
     - A single-threaded GBA core chosen with measurements (frame time on the iPhone, audio), with the threaded mGBA + cross-origin isolation fallback written up if needed.
     - An adapter page that boots the SDK stub, sends `ready`/`load.progress`, and maps `lifecycle.pause/resume` to the core.
     - Registered as a private draft.
   - **Acceptance:** on Kevin's iPhone, the draft opens from his game list, reaches the title screen in under 10 s, and the OGM Menu freezes the game and Resume continues it; Chromium QA green as well.
2. **Controls and layout** (OG #1271) (depends on 1 and the core bump with #1440).
   - **Scope:** manifest `inputs` (actions, `gameplay` and `menu` sets, icons, touch groups); `input.frame` → `buttonPress/Unpress`; `controlBindings` + `settings.keyboardBindings` → `bindKey`; integer scaling into `viewport` safe area; landscape presentation.
   - **Acceptance:** on the iPhone, sideways, the host pad starts a run, moves, shoots, bombs, dashes and opens the inventory, and nothing sits under the notch or the pad. A Bluetooth controller does the same; keyboard rebinding works in Chromium.
3. **Audio and away-pause** (OG #1272) (depends on 1).
   - **Scope:** `settings` mute/volume → `setVolume`; `pauseAudio/resumeAudio` with lifecycle; prove sound through the iPhone audio path, and if the host mirror is silent, add the core opt-out (frame-owned audio) as its own core PR.
   - **Acceptance:** on the iPhone, music plays after the first tap, the OGM sound toggle mutes it, switching apps pauses game and sound, and coming back shows the OGM pause with the game still frozen.
4. **Saves** (OG #1273) (depends on 1).
   - **Scope:** `saves:true`; SRAM → `save.write` on `saveDataUpdatedCallback` and on pause; `save.restore` before `loadGame`; no IndexedDB or localStorage.
   - **Acceptance:** on the iPhone, clear a room mid-run, close Safari, reopen the game, and the run resumes where the ROM's own resume puts it; the leaderboard survives.
5. **Edit mode basics** (OG #1274) (depends on 4 and the core bump with #1696).
   - **Scope:** `manifest.controls` + a `tuning` editor panel for the settings in the gap table, applied through SRAM bytes + core reset (`restart-scene`), with the SRAM version guard; actions New run and Clear save.
   - **Acceptance:** on the iPhone, in `?mode=edit`, set start floor 3 + god mode, tap New run, and the run starts on floor 3 without taking damage; switch to Ragnarok and the HUD shows it.
6. **Publish, card and QA** (OG #1275) (depends on 2, 3 and 4).
   - **Scope:** `credits.json` (Adam, Butano zlib, mGBA MPL-2.0 + source link, music source); logo and thumbnail from integer-scaled captures; card copy; `gm publish`; a play invite for the QA account; add it to the post-deploy play check.
   - **Acceptance:** Kevin sees The House of Loki in the catalogue with its card on his iPhone, taps Play and plays the published build; the QA play check is green.

## 6. Kevin decides

- **D1 (blocks everything):** does Adam agree to OGM hosting and changing *The House of Loki* privately, and where did the music (`Smallest_Tower.mp3`) and art come from? Until then nothing is built.
- **D2:** START opens the game's own inventory/pause screen. Keep it as an "inventory" button beside the OGM pause, or ask Adam for a ROM change so the OGM pause is the only pause.
- **D3:** priority versus the post-Monday queue. These are filed at priority:2, on hold.
- **D4:** do the save-state slots and .sav import/export from Adam's shell matter to him? They are dropped in this plan.
