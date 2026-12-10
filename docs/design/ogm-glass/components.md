# OGM Glass components

Class names are those in [glass.css](glass.css); the canvas's Components artboard shows each one. Build them once in `apps/web/src/components/` (core #1449) and use them everywhere.

| Component | Class | Spec |
|---|---|---|
| Glow backdrop | `.glows` | Four radial glows, 84 vw (330 px phone), drifting on 41/53/47/61 s. Shipped as `GlowBackdrop`; every app screen except play and the title town. |
| Pane | `.pane`, `.pane.strong`, `.pane.tint` | Fill `glass.fill` (.55) or `fill-strong` (.88 over a live game); blur 22 saturate 1.4; masked 1 px edge `glass.edge`; radius 20 (28 for sheets). Tint mixes 14% of a role colour and ends the edge in it. |
| Sheet | `.sheet` | Pane strong, inset 10 px, radius 28, over `.scrim`. Bottom sheets: radius 28 28 0 0 with a 44×5 grab handle. Enters with spring 600 ms. |
| Orb | `.orb` (+ `.sm` 40, `.lg` 60) | Round glass button, 48 px, gloss top half, inset white highlight. Solid only for `.go` (green), `.new` (yellow), `.rec` (red), `.live` (purple). Icon only; `aria-label` required. Badge `.dot` is always orange. Activity choice B adds a purple progress `.ring`. Icon always centred by `components/glass/circle-button.css`: a 22 px box (`--ogm-orb-icon`) filled by the drawing, never a text glyph or a nudge (#2190). |
| Pill button | `.btn` (+ `.go .new .warn .info .danger .ghost .glassy`, `.sm` 44, `.lg` 68, `.block`) | 52 px, Fredoka 18. Solid role colour with gloss and a coloured glow for the one main action per view; plain glass for secondary; ghost for cancel/skip. Disabled at 45% opacity, desaturated. |
| Status pill | `.pill` (+ `.work .you .done .fail .wait .soon`) | 24 px, Nunito 800 12. Text never colour alone: always the word. |
| Tag | `.tag` | 28 px outline chip: visibility (Published, Private), version, Estimate. |
| Count | `.cnt` | 20 px chip after a section label. |
| Section label | `.cap` | 11 px caps, muted, .09em. |
| Row | `.row` | 56 px min, radius 18, glass .5. Work rows stack title + % (blue, or orange when waiting on you), 8 px bar, status pill + last step. Review rows are orange-tinted with a 60–72 px thumb and an orange Review pill. Grouped rows (`.grp`) join with 2 px gaps and outer radius 18. |
| Progress bar | `.bar` (`.thin` 6 px) | Track `rgba(15,14,22,.6)`; fill blue (working), orange (waiting), green (done), mineral or gas gradient for resources. |
| Field | `.field`, `.input` | 52 px, radius 16, dark glass, caps label above. |
| Switch | `.switch[role=switch]` | 52×32, gloss knob; on = green. |
| Segmented | `.seg` | Pill track; selected = ink with gloss and dark text. Used for mode (Play/Edit), scope, role, text size, admin tabs. |
| Slider | `.slider` | 8 px track, green fill, 26 px gloss knob, speaker icon. |
| Host Back | `.orb` | Orb top left over a game, ← icon, `aria-label` Back (or the game's label). On every game screen but the title and live play (core #2180); a game cannot leave a player without it on a menu. |
| Leave game | `.orb`, PauseMenu artboards | In every game menu, sign-out icon, `aria-label` Leave game, no visible label. Goes to the games list; in an online match it leaves the room first. |
| Top bar | `.top` | 76 px phone: GM mark left, `.res` then menu orb right. Inner screens: back orb + h1 instead of the mark. |
| Resources chip | `.res` | 40 px glass pill: mineral icon + %, divider, gas icon + %. Border turns orange at ≤10% and red at 0. Opens Resources. |
| Resource meter | `.meter` | Icon, name, % right, thin gradient bar, reset or budget line. Low: orange ring; out: red ring and greyed icon. |
| Activity banner | `.banner` | 48 px purple-tinted glass pill with a pulse dot: "N agents working · <ticket> <n>%". Under the corner, never in play view. Opens Activity. |
| Chat | `.thread`, `.msg.a/.me/.sys`, `.step` | Agent bubbles glass, mine blue with gloss, system centred muted. Use shape or icon to distinguish states; media uses object-fit cover. |
| Composer | `.composer` | Glass pill: attach, text, dictate and live voice. Chat controls share one blue accent; embedded buttons have no border or shadow. |
| Live voice | VoiceLive artboard | Blurred game, blue breathing orb with waveform, my words muted above the agent's reply, three orbs: mute, end and show chat. |
| Choice card | `.choice`, `.pick` | Full-width media with a lettered orb (A, B…); selected = orange ring and glow. Every option has media. |
| Option tile | `.opt` | New Game tiles: 92 px, icon in the option's hue, near-clear fill; selected fills 14% of the hue, edge ends in the hue, hue glow. |
| Game cover | `.cover` | Fixed aspect (16:9 spotlight and desktop, 4:3 phone grid), bottom shade, Fredoka name, badges top left (Coming soon purple, Private tag). |
| New game | `.orb.new` 64 | Round yellow + at bottom right (Kevin 2026-11-13). |
| Touch controls | PlayView artboard | Translucent glass pads with action icons, never letters (core #1394). |
| Toast | Components artboard | Strong pane pill: icon, one line, one action. |
| Game card tilt | HomeTilt, ComponentsShipped artboards | Built in `apps/web/src/routes/games/Tile.tsx` + `tilt.ts` (#2161). The card leans toward the touch or pointer, at most 4°, `perspective(900px)`, and lifts on a deeper shadow (`0 24px 64px -8px`); it eases back on release (0.5 s). A vertical drag stays a scroll and a sideways slide never opens the game; still under Reduce Motion and on the opened card. |
| Floating stick | PlayStick, PlayView, ComponentsShipped artboards | OGM host control layer, `packages/host/src/overlay.ts` (#1542). 100 px ring (`rgba(0,0,0,.35)`, 1 px `rgba(255,255,255,.6)` edge) with a 44 px nub; at rest it sits 24 px from the corner at 20% opacity, and a touch anywhere in its zone (by default the bottom quarter of the screen on its side: half the width, half the height) moves it under the thumb at full opacity. One thumb owns it; buttons in the zone still take their own touches. Games declare it (`stickMode`, `stickZone`); never letters. |
| Limit reached sheet | LimitReached artboard | `apps/web/src/features/energy/LimitReached.tsx` (#2255). The one refusal sheet at zero Minerals for edit chat, ticket chat, New Game and a bug report's fix: strong pane 12 px in from the edges over the scrim (top bar left clear), greyed Minerals art, "Out of Minerals", the reset as weekday and 24-hour time, the refused request in a well marked saved, Remind me (a notice at the reset) and Edit by hand (go). Phone landscape: two columns; tablet and desktop: a centred 560 px pane. |
| Credits list | PauseCredits, ComponentsShipped artboards | `apps/web/src/routes/game/CreditsList.tsx` (#2160). One game's credits rolled like a film's: each role once as a caps label, then each pack (Fredoka, linked to its source), its author when it needs one, its licence muted. Lives in the game's pause menu (players: a Credits orb; owners: Settings › Credits); the app has no Credits screen. |
| Executor bar | TasksKit artboard, `.xc.fold` (`prototypes/ogm-glass/tasks.css`) | Not built (#2191). The chat folded under the task list: 76 px strong pane, fully rounded; blue chat orb, "Executor" over the newest message on one line, up chevron. The whole bar opens the chat. |
| Executor chat | TasksKit artboard, `.xc` (`prototypes/ogm-glass/tasks.css`) | Not built (#2191); the conversation is `features/executor-thread/`. Owner only today (the thread API). Strong pane, radius 28 on the open corners: the name (beside the list in landscape; the top bar carries it in portrait), `.thread` anchored to the newest message, the shared `.composer`. Blue is its one accent. |
| Editor asset picker | CatEditorAnim, CatEditorMusic artboards | `apps/web/src/components/glass/catalogue/EditorPicker.tsx`, mounted by `features/editor/EditorAssetPicker.tsx` for an `asset` widget (#1525). Strong pane, radius 28 28 0 0, top edge at 360 of 844 so the selected entity stays in view (full height and scrolling below 540 px tall; a centred 560 px sheet from 700 px wide); title, flat 40 px compare (animation) and add buttons; the catalogue players in their `compact` layout (animation: 130×150 stage beside the clip list, Now under the current clip, one play/position/loop row; music: A·now and B rows with waveforms, loop/play/switch, candidate rows with play, licence and length); Undo and the accent Swap, 52 px. Compare switches the animation player to its full layout. |
