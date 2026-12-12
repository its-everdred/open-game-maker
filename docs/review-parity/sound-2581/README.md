# New Game Sound parity

Each comparison shows the pinned canvas, the running app at the same viewport, and the absolute RGB difference amplified three times. The reference is export `b87c84eddf874020b8f67b9c04ba2d62c5fd9907`, canvas `1797062506-120d`, from PR #2603. Chromium ran at device pixel ratio 1 with reduced motion. [Executor release](https://github.com/its-everdred/open-game-maker/issues/2581#issuecomment-7648359949) · [Wave 3 review decisions](https://github.com/its-everdred/open-game-maker/issues/2538#issuecomment-7648263969)

The app column uses `/new?step=sound` with deterministic catalogue responses and exported cover art. The browser opens Music → Chiptune or SFX → Combat, applies the sample thumbs through the review dialog, and sends them to the Talk draft. It then selects two tracks for the selection comparisons. The submitted files contain the comparisons only. The export, intermediate captures and fixture harness stay outside the branch.

| Artboard | App comparison | Review |
| --- | --- | --- |
| [NgSoundA](NgSoundA-390x844-parity.png) | Music in portrait | Signed-off nested albums with darker shared card fills, floating Skip and Next, and a list that scrolls clear of them. |
| [NgSoundALandscape](NgSoundALandscape-844x390-parity.png) | Music in short landscape | Applies the signed design with the landscape rail and the coloured Next glow in the header. |
| [NgSoundAEffects](NgSoundAEffects-390x844-parity.png) | Effects in portrait | Effects use the same floating navigation, shared album layout, and short durations. |
| [NgSoundAEffectsLandscape](NgSoundAEffectsLandscape-844x390-parity.png) | Effects in short landscape | Effects use the short landscape navigation and filter rail. |
| [NgSoundFilters](NgSoundFilters-390x844-parity.png) | Open pack filters in portrait | This alternative filter artboard has no verdict. The production browser retains pack filters and Pack/A–Z/Z–A sort. |
| [NgSoundB](NgSoundB-390x844-parity.png) | Implemented Sound A in portrait | Superseded by Sound A. |
| [NgSoundBLandscape](NgSoundBLandscape-844x390-parity.png) | Implemented Sound A in landscape | Superseded by Sound A. |
| [NgMusicA](NgMusicA-390x844-parity.png) | Implemented Sound A in portrait | Superseded by Sound A. |
| [NgMusicALandscape](NgMusicALandscape-844x390-parity.png) | Implemented Sound A in landscape | Superseded by Sound A. |
| [NgMusicB](NgMusicB-390x844-parity.png) | Implemented Sound A in portrait | Superseded by Sound A. |
| [NgMusicBLandscape](NgMusicBLandscape-844x390-parity.png) | Implemented Sound A in landscape | Superseded by Sound A. |
| [NgMusicC](NgMusicC-390x844-parity.png) | Implemented Sound A in portrait | Superseded by Sound A. |
| [NgMusicCLandscape](NgMusicCLandscape-844x390-parity.png) | Implemented Sound A in landscape | Superseded by Sound A. |

## Interactive states

- [Portrait selection](NgSoundASelection-390x844-parity.png). The running up/down totals sit in their own pill, beside the current group with its labelled count. The selection stays above the floating wizard actions.
- [Landscape selection](NgSoundASelectionLandscape-844x390-parity.png). Recent thumbnails identify the selected tracks, and the Next arrow remains in the header.
- [Portrait review](NgSoundAReview-390x844-parity.png). The shared review popup dims the whole screen, including Skip and Next. The Done check is the primary action.

Finish saves thumbs up to the game allowlist and thumbs down to durable dislikes. Admission retries reuse the same review snapshot. The shared popover handles individual tracks, album selection, and notes on a selected group. Sending reviews carries the notes and votes into the Talk draft.

## Needs Kevin

The Studio logo and menu keep their production positions. The shared search and footer follow the Studio insets, and the existing Glass button type makes Skip a few pixels wider than in the canvas. The shared review popup keeps Details for the live catalogue record. Confirm those differences during look review.

The artboard for the open filter has no verdict. The app keeps its pack controls and sorting. The landscape pack list reflects the catalogue response, and production waveforms derive their peaks from catalogue metadata. Repeat playback on the Executor host with the original previews that the export keeps out of Git.
