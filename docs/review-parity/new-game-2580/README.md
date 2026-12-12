# New Game canvas review

The left column is the exported artboard from canvas `1797047536-afb5` at
`b619b7fa492de73c056a94897bc3e02ba515e335` ([export #2593][export]). The center column is the local web production
build at the artboard's native viewport. The right column shows the absolute RGB difference multiplied by three.

| Viewport | Captures |
| --- | --- |
| 390 × 844 | [Genre](NgGenre-390x844.png), [Look](NgLook-390x844.png), [Adjust](NgAdjust-390x844.png), [Adjust packs](NgAdjustPacks-390x844.png), [Summary](NgSummary-390x844.png) |
| 390 × 844 | [Fonts](NgFonts-390x844.png), [Search](NgFontsSearch-390x844.png), [Filter](NgFontsFilter-390x844.png), [Picked](NgFontsPicked-390x844.png), [Interview](NewGameChat-390x844.png) |
| 844 × 390 | [Adjust](NgAdjustLandscape-844x390.png), [Fonts](NgFontsLandscape-844x390.png) |
| 1440 × 900 | [Adjust](NgAdjustDesktop-1440x900.png), [Fonts](NgFontsDesktop-1440x900.png) |

The app captures use local catalogue, account and conversation fixtures. The title sample, typefaces, catalogue data and
counts, selected answers, and conversation copy depend on the player's choices or server responses.
NgAdjustAssets is part of the unified asset-browser work in [#2538][asset-browser].

## Needs Kevin

- **Wizard frame.** The app keeps its centered heading in the safe area and its existing logo, menu and Back control.
  In compact landscape, Next and the Adjust tally sit in the header above the scrolling content. The desktop artboards
  also place these actions in the header and group Back, title and dots on the left. The app keeps the full ten-step
  journey, including Sound. Most New Game artboards show nine dots.
- **Look.** The app keeps the current family picker and the separate pack preview with real camera choices. The canvas
  shows a two-column gallery with representative art and usage badges. The AI-generated offer follows the existing
  product rule for asset filtering controls. [Glass skill][glass]
- **Desktop Adjust.** The app keeps the drill navigation and shared filter controls. The canvas adds staged answers
  in a persistent rail and a pack list alongside the set grid. The shared browser work is tracked separately in
  [#2538][asset-browser] and [#2562][asset-browser-pr].
- **Pack header.** The set-wide preference buttons sit below the centered heading in the app. The canvas places them
  beside the title. The asset count is the pack's catalogue total, and appears when the catalogue supplies it.
- **Summary.** The app keeps the decision rows as editable actions and the footer advances once inventory is ready.
  The canvas draws individual choice icons on the rows and a separate footer settings control. The app's inventory
  counts include Effects and a combined Audio count. The canvas draws separate Music and SFX counts.
- **Fonts.** The app uses the catalogue's actual font availability and license indicators and the player's title preview.
  The canvas shows a preset title, cover and typeface. The app supports independent slot search, categories and supported
  styles. The app uses the live game flow for its next route through Sound.
- **Interview.** The app keeps the shared conversation composer, draft-backed messages and Finish action. The canvas
  shows example quick replies and a Make the plan button. Composer work is tracked in [#2490][composer].
- **Genre.** Genre and capacity behavior belongs to [#2551][genre]. The capture shows the existing behavior for comparison.

[export]: https://github.com/its-everdred/open-game-maker/pull/2593
[glass]: ../../../skills/gm-glass/SKILL.md
[asset-browser]: https://github.com/its-everdred/open-game-maker/issues/2538
[asset-browser-pr]: https://github.com/its-everdred/open-game-maker/pull/2562
[composer]: https://github.com/its-everdred/open-game-maker/issues/2490
[genre]: https://github.com/its-everdred/open-game-maker/issues/2551

## Local verification

- The web production build, web TypeScript check and Glass UI checks passed.
- Chromium completed the phone journey through game creation, scope admission and queueing at reset.
- The browser checks covered centered titles with asymmetric safe areas, large catalogue images and visible preference
  controls, and independent font searches and selections across 844 × 390 and 1440 × 900.
- The final landscape Fonts check confirmed that the first font card is fully visible at 844 × 390.
- The landscape font assertion failed on the unchanged app because both font sections were visible. The updated app
  passed the assertion.
- The affected web tests passed 37 of 37. The earlier full package run passed 2,406 of 2,414 tests, with eight
  five-second timeouts on the shared runner.
