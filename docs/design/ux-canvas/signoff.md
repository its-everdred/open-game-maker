# Canvas sign-off

Kevin's verdict on each page and artboard of the canvas export (version 1797047536-afb5), as of 2026-12-11. Sources:
his picks on the review page (relayed on #2502), his approvals of the menu rows (flat, like prod), Toast, orbs and
pills, the New Game sound phone views and the effects view (relayed by the coordinator, 2026-12-11), the asset browser review (#2538), the Resources review (#2539),
themes (#2489), the chat bar (#2490) and the UI library cards (#2422, #2423). The canvas had no comments.

States:

- **signed off**: Kevin approved it, or picked it over prod. His words are quoted.
- **changes requested**: his exact words, and what to change on the canvas. "Applied" means the change is on the
  canvas in this version and waits for Kevin's re-look; "open" means the canvas still has to change.
- **awaiting his look**: a design pass changed it after his last verdict (round 2 of pass A, passes C and D).
- **superseded**: replaced on the canvas by the artboard named; do not build it.
- **no verdict yet**: Kevin has not reviewed it.

Where Kevin wrote "see claude", the row says **details with coordinator**.

The "design pass" column names the pass that last changed the artboard. All four passes have landed in this export:

- **A** (round 2): Games, SignIn, menus, Components (Toast, orbs, pills).
- **b**: AssetBrowser, NgSound*, ABSound.
- **C**: Activity timeline, the shared chat composer (ChatComposer, `chat.css`), the gas icon.
- **D**: the Themes artboard, `themes.css`, `assets/lib/`.

A pick of **prod** means the canvas should match prod. Those artboards were changed to match prod on the canvas (#2551).

## Start

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Main, TitleSound, TitleSoundLandscape | no verdict yet | — | — | — |
| SignIn, Join | signed off (prod); SignIn awaiting his look | Sign-in: Prod, "prod glossy glass is more current" | applied: SignIn matched to prod's glossy glass | A r2 |
| Account | no verdict yet | — | — | — |
| Prod* (6) | no verdict yet | — | prod stills | — |

## Games

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Games | signed off (prod); round 2 awaiting his look | Games list: Prod | applied: matched to prod | A r2 |
| GamesLandscape | changes requested, open | Games list (landscape): Prod, "this already looks good in prod. just allow the tags to take up multiple rows if there is room for them and they wont overflow in a weird way" | let the tags wrap onto more rows where they fit, without overflowing | A r2 |
| GamesOpen, GamesOpenPlayer | menu rows signed off (flat, like prod); game cover unclear | Menu rows: Canvas, "prod glossy glass borders is best, but i like the icons of canvas"; then approved flat rows like prod (pass A). Game cover: Library, "i dont actually understand what im viewing here." | applied: flat menu rows like prod, with the canvas icons; cover matched to prod. The cover needs a clearer question for Kevin. | A r2 |
| AccessEntry, Versions, Access | no verdict yet (prod ships the approved settings design, #2041) | — | — | — |
| Prod* (8) | no verdict yet | — | prod stills | — |

## New Game

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| NgGenre | changes requested, applied | Canvas, "remove the text, but add the number of options as filled in circles above approve. as player selects, fill in up to 3. label text that says "Pick up to 3" above it." | applied: text removed, three circles above Approve that fill as he picks, "Pick up to 3" label | — |
| NgLook, NgAdjust, NgAdjustPacks, NgAdjustAssets, NgSummary, NgFonts, NgFontsSearch, NgFontsFilter, NgFontsPicked, NewGameChat | no verdict yet | — | — | — |
| Prod* (6) | no verdict yet | — | prod stills | — |

## New Game: sound

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| NgSoundA, NgSoundAEffects | signed off | New Game sound: Canvas, "i like the album nesting of canas, but cards of prod"; then approved the phone views and the effects view | albums nested inside prod's glass cards, art and waveforms on every row | b |
| NgSoundALandscape, NgSoundAEffectsLandscape | no verdict yet (the phone views they follow are signed off) | — | — | b |
| NgSoundFilters | no verdict yet | — | — | — |
| NgSoundB, NgSoundBLandscape | superseded by NgSoundA (round 2 A) | — | — | — |
| NgMusicA, NgMusicALandscape, NgMusicB, NgMusicBLandscape, NgMusicC, NgMusicCLandscape | superseded by round 2 (canvas note "Round 1 · Superseded") | — | — | — |

The sound browser also follows the one asset browser (ABSound, below).

## Play

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| BugReport | signed off | Bug report: Canvas | — | — |
| PauseMenuPlayer, PauseMenu | no verdict yet (prod ships the approved menu family, #2155); menu rows signed off (flat, like prod) | — | gas icon (pass C) | A r2, C |
| PlayView, LimitReached | no verdict yet | — | LimitReached: gas icon | C |
| Prod* (8) | no verdict yet | — | prod stills | — |

## Edit

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| AgentChat, VoiceLive | changes requested, applied (chat bar, #2490); awaiting his look | Expanded: "send overflows, but generally like this. the two way chat should be a selection once the user clicks mic, so remove the chat bubble." Point: "i like the prod + button for new game". Pointed: Approve, "make sure to consolidate all chat UI/UX" | applied: one chat bar everywhere, the ChatComposer artboard (`chat.css`). Send appears only with text; the mic opens a Dictate / Talk live menu, so no separate chat bubble; + button as in prod | C |
| EditMenu | no verdict yet; menu rows signed off (flat, like prod) | — | gas icon | A r2, C |
| Editor, EditorPicks, Visuals, Arena, CatEditorAnim, CatEditorMusic | no verdict yet | — | Editor: ChatComposer and gas icon | C (Editor) |
| Prod* (7) | no verdict yet | — | prod stills | — |

## Play / Edit test

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| all 14 (Cellar*, Prod*Pe) | no verdict yet | — | — | — |

## Review & activity

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Review | signed off | Review screen: Canvas | — | — |
| Activity | changes requested, applied | "canvas is in the right direction, but i want to borrow from the UI options of the aiur dashboard. there should be buttons that switch between a list view, a kanban board, and a gant chart view." Also (#2539): "anywhere we have a ticket list and there is a relevant screenshot or visual we could show to encompass the work, let’s include it on the left side of the  card. maybe have it fade the right side of the image into the background of the card and have the card title text centered and positioned over the right side of the image." | applied: List/Board/Timeline switch; work cards with the screenshot on the left; the Timeline (Gantt) view, shown in BuildOrder. Awaiting his look. A Board (kanban) artboard is still missing. | C |
| BuildOrder, BuildOrderDesktop | changes requested, applied; awaiting his look | Build order: Canvas, "combine this with what i said in the activity screen. this would be one of the 3 views discussed" | applied: now "Activity · timeline", Activity with `view="gantt"` behind the same switch | C |
| TicketChat | changes requested, applied; awaiting his look | the #2539 work-card note above | applied: work cards; ChatComposer | C |
| Prod* (2) | no verdict yet | — | prod stills | — |

## Catalogue

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| AssetBrowser, ABCatalogue, ABCatalogueDesktop, ABNewGame, ABEditorPicks, ABSound | changes requested, applied | approved flows 2, 3, 14, 19, 21, 24, 28 (#2538). Flow 27: "remove “in game” tags. actual first in game asset should have its top right circle filled in with green thumbs up. selection state should be blue with check box in it to select and send to an agent to say what to do with it". Flow 29: "oh i like this, but instead of “allow” button, do green thumb icon, red down thumb to quick approval or remove , or blue message icon to attach it in chat." Consolidation cards: "hybrid approach … see core #2538", details with coordinator | applied: no "In-game" tag, green thumbs-up circle, blue checkbox selection, icon-only selection bar (thumbs up, thumbs down, message); ABSound follows NgSound (pass b) and asset browser round 3. Awaiting his look. | b |
| ABChat | changes requested, applied | flow 25: "this is the chat UI i want everywhere, just update and use prods glossy glassy borders" | applied: prod's glass rim; ChatComposer | b, C |
| ABAllowlist | changes requested, applied | Allowlist: Canvas, "see claude", details with coordinator (summary on #2538: Allowed / All assets toggle; allowed, not yet allowed and disliked states; a slide-up pane for a dislike) | applied in AssetBrowser's allowlist mode | — |
| CatAllowlist, CatAllowAdd | superseded by ABAllowlist | — | — | — |
| CatHome, CatAnim, CatAnimCompare, CatAudio, CatModel, CatMap, CatFlag | no verdict yet (prod ships the approved catalogue design, #2157) | — | — | — |
| Prod* (2) | no verdict yet | — | prod stills | — |

## Settings & admin

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Resources, ResourcesDesktop, ResourcesGames, ResourcesGamesDesktop, ResourcesAdmin, ResourcesAdminDesktop | changes requested, applied | Resources: Canvas, "prod has the correct icon fro gas, plz update the canvas with it. see claude for more details", details with coordinator. #2539: all 17 stills approved; the work-card note (see Activity); still 03: "see above image comment, but in this context use the game thumb+title" | applied: prod's gas icon; work cards; game thumbnail and title per game. Open for Kevin: header A or B. | C (gas icon) |
| Settings, Admin, Users, UsersInvite, UserType | no verdict yet (prod ships the approved settings design, #2041) | — | Settings: gas icon | C (Settings) |
| Prod* (12) | no verdict yet | — | prod stills | — |

## Future

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Saves, Forks, MapBrowse, ExternalGames, ModelSettings | no verdict yet | — | — | — |

## Landscape & desktop

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| TitleSoundLandscape | no verdict yet | — | — | — |
| GamesLandscape | see Games | — | — | A r2 |
| CatHomeDesktop | no verdict yet | — | — | — |
| PauseLandscape | no verdict yet | — | — | — |
| the other 28 (Editor*, Arena*, Access*, Users*, CatHome*, NgAdjust*, NgFonts*, BuildOrderDesktop, DevPanelKit, Prod*) | no verdict yet (BuildOrderDesktop: see Review & activity) | — | EditorLandscape, EditorDesktop: ChatComposer, gas icon | C (Editor*) |

## Open choices

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| BannerA, BannerB, BannerC | signed off (canvas over prod) | Activity banner: Canvas | the pick does not name A, B or C; gas icon | C |
| ChatA, ChatB | changes requested, applied (chat bar, #2490); awaiting his look | see AgentChat | applied: ChatComposer, as in AgentChat | C |
| StartA, StartB | no verdict yet | — | — | — |
| PicksTabs, PanelDrawer | no verdict yet | — | — | — |

## Coverage

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Coverage | no verdict yet (reference) | — | — | — |

## System

| artboard | state | Kevin's words | canvas change | design pass |
|---|---|---|---|---|
| Tokens, Components | Toast, orbs and pills signed off; themes applied in pass D, awaiting his look (#2489) | Light themes: all five sheets approved, "Light A and C are good, id like both dark and light background colors to slowly animate, move around, and change color over time between different beautiful gradients. dark may already a little." "orange on orange is a little hard, we just need to be minful on light mode that background colors will interfere more with foreground. we could solve this with slight soubtle borders and/or shadows". Progress (light): "too boring, i suggest we do brighter colors bg for light mode, darker colors bg for dark". Colour: "we can use the color bg for light mode". Dialogs: "i don’t understand the red, is that literal or are you circling to show me?" (the red was a marker for the review still only). Toast: Canvas, "\"Play\" should be a triable play button, we should be using prod glassy glossy borders" Toast, orbs and pills: approved (relayed 2026-12-11) | applied: toast Play orb and prod rim (signed off). Themes: see the Themes row. Tokens grew to 1440×2000 and loads `themes.css`. | A r2, D |
| CatKit | no verdict yet | — | — | — |
| Themes (new) | awaiting his look (#2489) | his light-theme words in the Tokens row | Dark, Light A · Sunrise and Light C · Prism side by side: buttons, orbs, options, choices and picture choices on moving gradient backgrounds, with `themes.css` | D |
| ChatComposer (new) | awaiting his look (#2490) | his chat-bar words in the AgentChat row | the one chat bar: attach, field, Send with text, mic menu (Dictate, Talk live), dictating and live states | C |
