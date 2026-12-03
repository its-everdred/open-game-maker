# Credits

Each game build generates `CREDITS.md` and publishes `credits.json` from `assets.lock.json` and optional
`code-credits.json`. The latter is an array of objects with `name`, `author`, `url`, `license` and `licenseFile`
(the licence's path in the game). For example:

```json
[{ "name": "Example", "author": "Example author", "url": "https://example.com/project", "license": "MIT", "licenseFile": "src/vendor/LICENSE" }]
```

If `CREDITS.md` differs from the generated result, the build stops without overwriting it. Move any hand-written
credits into `code-credits.json`, remove `CREDITS.md`, and build again to regenerate it. Commit the resulting file.
The pause menu’s
**Credits** screen groups used packs by licence and shows their attribution and source. This is the same host HUD for
2D and 3D games.

Game Maker **Settings → Credits** lists packs used by every current game build in the signed-in family, followed by
the fonts and third-party libraries the app ships. Private licensed packs are identified as private and linked to
their public vendor source; raw files and download actions are never exposed.
