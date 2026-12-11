# OGM app: full UX (canvas export)

This is an export of the Claude Design canvas "OGM app: full UX":
https://claude.ai/artifact/2ekq1AipAUJgJveNDJxRRr

- Exported 2026-12-11 from version 1797016371-0661.
- On 2026-12-11 the prod stills were fixed and republished as version 1797019117-333a. Those fixed files are included here.
- 15 pages and 182 artboards. Paths are as in the artifact (`project/…`, `_blob/<id>`), and `project/canvas.json`
  holds the layout, notes and page order.

Other files in this folder:

- `gaps.md`: each artboard against prod, with picks and the Open choices.
- `components.md`: the canvas components against the UI library.
- `consolidation.md`: purposes that more than one UI serves.

## Viewing offline

```
cd docs/design/ux-canvas && python3 -m http.server 8765 --bind 127.0.0.1
```

Open http://127.0.0.1:8765/ for `index.html`, which shows every artboard by page. Serve this folder as the root,
because the images are absolute `/_blob/<id>` paths.

`project/support.js` is a local stand-in for the canvas runtime, which the artifact supplies at serve time. It does
three things:

- fills the `{{holes}}` from each artboard's script
- runs the `ref` wiring
- re-types the SVG blobs, which have no file extension

Small runtime differences from the canvas are possible.

## Files kept out of git (over 1 MB)

These files are on the host, at the same paths under `~/games/open-game-maker-2000/assets-local/design/ux-canvas/`:

- `_blob/cf800d793cb7c2159afcaaa5b1aeb355` (Goblin Cellar logo)
- `_blob/cba57211a7252590dd9c2d98e1da74a3` (Goblin Cellar thumbnail)
- `project/previews/0fe5d59178ed.mp3`, `1e77b1e1b727.mp3` and `23ab977124ca.mp3` (NgMusic previews)

Copy them in to see those images and hear those tracks.

## Pages → artboards

- **Start** (11): Main, TitleSound, SignIn, Join, Account, ProdTitle, ProdSignin, ProdJoinInvalid, ProdWelcome, ProdConnectGithub, ProdTitleSignedin
- **Games** (14): Games, GamesOpen, GamesOpenPlayer, AccessEntry, Versions, Access, ProdGames, ProdGamesMenu, ProdGamesDetailGc, ProdGamesDetailTags, ProdSlugGc, ProdVersionsGc, ProdReleasesGc, ProdMergeGc
- **New Game** (17): NgGenre, NgLook, NgAdjust, NgAdjustPacks, NgAdjustAssets, NgSummary, NgFonts, NgFontsSearch, NgFontsFilter, NgFontsPicked, NewGameChat, ProdNewGenre, ProdNewVibe, ProdNewFamily, ProdNewWorld, ProdNewPlayers, ProdNewView
- **New Game: sound** (13): NgSoundA, NgSoundALandscape, NgSoundAEffects, NgSoundAEffectsLandscape, NgSoundB, NgSoundBLandscape, NgSoundFilters, NgMusicA, NgMusicALandscape, NgMusicB, NgMusicBLandscape, NgMusicC, NgMusicCLandscape
- **Play** (13): PlayView, PauseMenuPlayer, PauseMenu, BugReport, LimitReached, ProdPlayGc, ProdPlayGcMenu, ProdSliceGc, ProdPlayRef, ProdShowcase, ProdLive, ProdNotFound, ProdPlayGcBug
- **Edit** (15): Editor, EditMenu, EditorPicks, Visuals, Arena, CatEditorAnim, CatEditorMusic, AgentChat, VoiceLive, ProdEditGc, ProdAssetsGc, ProdEditShell, ProdEditShell844x390, ProdEditShell820x1180, ProdEditShell1180x820
- **Play / Edit test** (14): CellarLinks, CellarPlay, CellarPlayLandscape, CellarPlayTablet, CellarVictoryPortrait, CellarDefeatPortrait, CellarVictoryLandscape, CellarDefeatLandscape, CellarVictoryTablet, CellarDefeatTablet, CellarStates, ProdPlayGcPe, ProdPlayGcMenuPe, ProdSliceGcPe
- **Review & activity** (6): Review, Activity, TicketChat, BuildOrder, ProdReviewQa, ProdReviewBlobs
- **Catalogue** (11): CatHome, CatAnim, CatAnimCompare, CatAudio, CatModel, CatMap, CatFlag, CatAllowlist, CatAllowAdd, ProdCatalogue, ProdCatalogueFilters
- **Settings & admin** (18): Settings, Resources, Admin, Users, UsersInvite, UserType, ProdSettings, ProdSettingsCredits, ProdSettingsEnergy, ProdAdmin, ProdAdminMembers, ProdAdminInvites, ProdAdminUsers, ProdAdminBudgets, ProdAdminEnergy, ProdAdminBuilds, ProdAdminBuildDetail, ProdAdminIntake
- **Future** (5): Saves, Forks, MapBrowse, ExternalGames, ModelSettings
- **Landscape & desktop** (32): TitleSoundLandscape, GamesLandscape, PauseLandscape, EditorLandscape, ArenaLandscape, AccessLandscape, UsersLandscape, CatHomeLandscape, NgAdjustLandscape, NgFontsLandscape, EditorDesktop, BuildOrderDesktop, CatHomeDesktop, NgAdjustDesktop, NgFontsDesktop, DevPanelKit, ProdGamesLandscape, ProdPlayGcLandscape, ProdEditGcLandscape, ProdCatalogueLandscape, ProdSettingsLandscape, ProdGamesDesktop, ProdPlayGcDesktop, ProdEditGcDesktop, ProdCatalogueDesktop, ProdSettingsDesktop, ProdAdminDesktop, ProdAdminMembersDesktop, ProdAdminInvitesDesktop, ProdAdminBudgetsDesktop, ProdAdminBuildsDesktop, ProdAdminBuildDetailDesktop
- **Open choices** (9): BannerA, BannerB, BannerC, ChatA, ChatB, StartA, StartB, PicksTabs, PanelDrawer
- **Coverage** (1): Coverage
- **System** (3): Tokens, Components, CatKit

## Prod stills recaptured 2026-12-11

The 12-02 stills in these Prod* artboards showed broken game images, blank game frames or white pages. Each was
recaptured on prod with the QA account (Chromium, DSF 2) and republished to the artifact. The play stills show Goblin
Cellar's title and loading art, not gameplay. The notes in the artboards still give the date as 2026-12-02.

- ProdAssetsGc, ProdCatalogueLandscape
- ProdEditGc, ProdEditGcDesktop, ProdEditGcLandscape
- ProdGames, ProdGamesDesktop, ProdGamesDetailGc, ProdGamesDetailTags, ProdGamesLandscape, ProdGamesMenu
- ProdMergeGc, ProdNewFamily
- ProdPlayGc, ProdPlayGcBug, ProdPlayGcDesktop, ProdPlayGcLandscape, ProdPlayGcMenu, ProdPlayGcMenuPe, ProdPlayGcPe
- ProdSettingsDesktop, ProdSettingsEnergy, ProdSettingsLandscape, ProdSlugGc

## Known issues in the canvas

- Thirteen artboards link to `NgFonts.html` and thirteen to `NewGameChat.html`. The files are `.dc.html`, so those
  links go nowhere.
- ProdSettingsEnergy shows "Sign in again" on prod, although the QA account is signed in.
