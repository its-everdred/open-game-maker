# OGM app: consolidated design inventory (2026-12-02)

Consolidated canvas: https://claude.ai/artifact/2ekq1AipAUJgJveNDJxRRr (Claude Design, private, its.everdred login), 88 artboards on 12 pages in flow order.

Source of truth used: the OGM Glass canvas (https://claude.ai/artifact/2R9v9J41qPrtnay5DbbUjM, owned by the other login, not readable from its.everdred) through its committed export `prototypes/ogm-glass/` at core `origin/main` (export 2026-11-27, with export-only edits through 2026-11-30 for #1527, #1552, #1626, #1639). Spec: `docs/design/ogm-glass/` (README, screens.md, components.md, tokens.json, glass.css). Every artboard was converted from the export, with no redesign. Pack art is uploaded from `assets-local/review/design-ogm-glass/img/` and the links between artboards point at the new canvas. Exceptions: the player play menu is derived from the export (see Play), and the Games states were rendered from `GamesList.html`'s own script.

Status key: **approved**: Kevin approved it (OGM Glass cards, 2026-11-26/27). **in review**: the export README says it awaits review. **built**: an `apps/web` PR merged. **future**: designed, not built.

## Start

| Screen (artboard) | Chosen source | Status | Superseded sources | Conflicts / notes |
|---|---|---|---|---|
| Title + Start (`Main`) | OGM Glass `Title` | approved, existing | "OGM Title Screens", "Title Screen Options", "Title Town Loops", "Open Game Maker 2000" (Oct 26/30 artifacts on this login) | Start button style is still an open choice (StartA / StartB, page Open choices) |
| Title: tap for sound (`TitleSound`) | export `TitleSound` (#1626) | in review, built (#1628, #1680) | none | Export-only, not on the OGM Glass canvas |
| Sign in (`SignIn`) | OGM Glass `SignIn` | approved | none | |
| Invite / join (`Join`) | OGM Glass `Join` | approved | none | Family invite access changed in #1719 / #1710 (invite settings switch removed); the artboard predates this |
| Account + role switch (`Account`) | OGM Glass `Account` | approved, not built (#1448) | none | |

## Games

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Games list, closed (`Games`) | export `GamesList.html?n=4&sel=none` (#1639) | in review, built (#1643, 2026-12-01) | OGM Glass `Home` (2-per-row grid), `HomeLandscape`, `HomeDesktop` | Canvas still shows the grid as Home. The one-per-row list is newer and shipped, so it wins |
| Game opened, owner / editor (`GamesOpen`) | `GamesList.html?sel=1` | in review, built | OGM Glass `GameSheet` (Publish / Versions / Activity tiles) | Play / Edit / settings cog |
| Game opened, player (`GamesOpenPlayer`) | `GamesList.html?sel=1&guest=1` | in review, built | none | Play only |
| Game settings (`AccessEntry`) | export `AccessEntry` (#1639) | in review | none | |
| Versions + publish (`Versions`) | export `Versions` (#1639) | in review | OGM Glass `Publish` | Coming soon toggle moved here (#1475, #1624) |
| Game access (`Access`) | OGM Glass page Game access (#1497, v2 2026-11-27) | approved round 2, built (#1514, #1566) | none | |

## New Game

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Genre, Look (`NgGenre`, `NgLook`) | export `Ng*` (#1527) | in review | OGM Glass `NewGame` (step 1 of 6) | The form is now 9 steps (10 with Sound). Steps 2, 4 and 5 have no artboard |
| Adjust: sets / packs / assets (`NgAdjust*`) | export (#1527) | in review, partly built (#1690 allowlists) | none | |
| Start with (`NgSummary`) | export (#1527) | in review | none | |
| Fonts x4 states (`NgFonts*`) | export (#1527, #1552) | in review | none | Fonts are Google stand-ins |
| Sound / music step | NOT INCLUDED. Canvas "New Game Music" https://claude.ai/artifact/KKvZv8qykGXej9kqHf5mjh (this login, 2026-11-30): round 1 A/B/C and round 2 A (list) / B (album grid) + filter sheet | in review (#1693, on hold until after Monday) | none | No pick recorded for the layout. Kevin's notes on #1693 are about editor music tracks, not the step's layout. Add the picked round-2 option once he chooses |
| Interview (`NewGameChat`) | OGM Glass `NewGameChat` | approved | none | |

## Play

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Play view (`PlayView`) | OGM Glass `PlayView` | approved | none | Only the translucent menu orb at top right (#688) |
| Play menu, player (`PauseMenuPlayer`) | DERIVED here from OGM Glass `PauseMenu`: only Resume, Report a bug, Exit | follows PR #1714 for #1420 (open, not merged) | none | No approved artboard exists for the player menu. The OGM Glass README says players see Resume, Ask/Report a bug, sound, Settings and Games. PR #1714 says only Resume, Exit and Report a bug. This canvas follows #1714 |
| Play menu, editor / admin (`PauseMenu`) | OGM Glass `PauseMenu` | approved | "Pause Menu Pick" (2026-11-16), "Editor + Play Menus" (2026-11-24) on this login | PR #1714 swaps the circle grid for one hamburger orb that also shows build progress. That is closer to choice B (ring on the menu orb) than to the A banner the main artboards show |
| Report a bug (`BugReport`) | OGM Glass `BugReport` | approved | none | |
| Limit reached (`LimitReached`) | OGM Glass | approved | none | |

## Edit

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Editor (`Editor`) | OGM Glass `Editor` | approved | "Editor + Play Menus" (11-24), `docs/reference/editor-mockups` (dungeon / racetrack references) | Game-declared editor panels shipped in #1696 after the design |
| Edit menu (`EditMenu`) | OGM Glass | approved | "Editor + Play Menus" | |
| Editor picks, Visuals, Arena | OGM Glass page Developer console | approved, post-Monday build (#1472) | none | Picks-as-tabs and side-drawer variants are still open (page Open choices) |
| Pickers: animation, music | export `CatEditorAnim`, `CatEditorMusic` (#1504) | in review | none | |
| Agent chat (`AgentChat`) | OGM Glass `AgentChat` | approved | "App Conversation" (2026-11-17), `docs/mocks/854` | The chat pane's Reviews tab (Kevin 11-27, screens.md) has no artboard. Editor chat as half sheet or full screen is still open (ChatA / ChatB) |
| Two-way voice (`VoiceLive`) | OGM Glass | approved | none | "aiur voice conversation page" (11-30) is aiur's own page, not OGM |

## Review & activity

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Review question (`Review`) | OGM Glass + Re-review checkbox (export 2026-11-28, #1564 built) | approved | "Blobs Review Queue" pages, "Review Queue", "OGM Review (everdred)" (Executor review pages, not app screens) | Creator review option preferences (#1726) and the review-intensity setting (#1393, mocks in `docs/mocks/1393`, A-D) have no artboard |
| Activity, Ticket chat, Build order | OGM Glass | approved | none | Activity entry point: A / B / C still open |

## Catalogue

All 9 phone artboards come from the export `Cat*` (#1504) and are in review. Built: #1687 (global catalogue), #1694 (preview players), #1690 (allowlists). Nothing is superseded.

## Settings & admin

| Screen | Chosen source | Status | Superseded | Conflicts / notes |
|---|---|---|---|---|
| Settings, Minerals + Gas | OGM Glass | approved | none | Gas icon is a stand-in. Energy now reads aiur capacity (#1676) |
| Admin | OGM Glass `Admin` | approved | none | |
| Admin: users, Invite user, Change user type | OGM Glass page Game access (v2) | approved round 2 | OGM Glass `AdminInvite` | |

## Future, landscape and desktop, open choices, system

- **Future:** Saves, Forks, MapBrowse, ExternalGames and ModelSettings, all from OGM Glass, all future. Versions moved out of Future into Games.
- **Landscape and desktop:** 10 phone-landscape and 6 desktop artboards from OGM Glass and the exports. `GamesLandscape` is the same Games list DOM at 844×390. `HomeLandscape` and `HomeDesktop` were left out because the grid they show is superseded.
- **Open choices:** BannerA/B/C, ChatA/B, StartA/B, PicksTabs and PanelDrawer. No decision is recorded in the repo.
- **System:** Tokens, Components and Catalogue components (CatKit).

## Screens that could not be reached or have no design

- **Other login (kevinweaver2):** the OGM Glass canvas `2R9v9J41qPrtnay5DbbUjM` and the review page `J677BXMrKJq59bngg11n2i` both return not found here. The repo export of the canvas was used instead. Canvas edits made after the 2026-11-27 export, other than those carried in the repo, are not in this canvas.
- **No design at all:** the player play-menu artboard (derived here), New Game steps 2, 4 and 5, the chat Reviews tab, review-intensity and energy-preference settings, the account screen's view-as flow beyond the one artboard, and New Game music / sound until a pick.
- **Not consolidated:** older pick pages on this login that only held options for a decision now made (Pause Menu Pick, App Conversation, Title Screen Options, the Oct 30 title and music picks). Game-specific design canvases (Blobs, Dusk Helm) are out of scope: they are game UI, not OGM chrome.
