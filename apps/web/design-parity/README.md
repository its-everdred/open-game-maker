# App screen parity

`screens.json` connects each approved screen to its original HTML `source`, app `route`, deterministic `fixture`,
supported `viewports`, and matching `parts` selectors. `implementation` and `resources` are workspace-relative paths;
a trailing slash covers a directory. An entry without a source is not selected. Change selection compares individual
inventory entries and selects a screen when its source, a declared resource, or its implementation changes. It compares
commits from the supplied base to HEAD, not uncommitted files. Add a screen only after its design is approved and its
fixture and offline resources are reproducible.

The initial entry uses the approved New Game artboard in `prototypes/ogm-glass/NewGame.html` (see the prototype README
and `docs/design/ogm-glass/screens.md`). Its fixture signs in a synthetic creator, mocks the app APIs, visits `/new`,
and chooses Adventure and RPG as in the artboard. It removes only the initial title-screen poster and its preloads from
the served app shell; those are gone by the time this route is visible and need host-local title-town assets. The app's
JavaScript, CSS and route are otherwise the built app. Unexpected API calls, failed resources, external requests and
missing parts are errors. The original prototype stays unchanged.

The Fredoka and Nunito font files are from the Google Fonts repository at commit
`97b86ff6f36da243cc5de16185f9e82eebec2970`; each font's SIL Open Font License is alongside it. During capture the
fonts stylesheet is redirected to these local files for both the artboard and app; no network access is needed.

Build `apps/web/dist` with `pnpm --filter @ogm/web build` and install Playwright Chromium for `@ogm/gm-verify`. From the
repository root:

```sh
gm design changed origin/main --app
gm design parity --app --screen new-game --out /tmp/app-parity
```

`--dist` chooses another built app directory. Only listed viewport sizes are compared; others appear in `notDesigned`.
The report records the Git head, whether the checkout is dirty, source and design-resource hashes, a fingerprint of
the supplied app build, frame and part scores, errors and `pass`. The fingerprint identifies the captured build; it
does not establish that the build was produced from HEAD. A missing resource or capture error cannot pass. A dirty tree
cannot pass either. The command returns 1 for visual differences and tool errors; a CI caller must keep both advisory:

```sh
if screens=$(gm design changed origin/main --app); then
  while read -r kind screen; do
    [ "$kind" = app ] || continue
    gm design parity --app --screen "$screen" || echo "App parity reported differences or an error: $screen"
  done <<EOF
$screens
EOF
else
  echo 'App parity selection failed'
fi
```

The plain selection format is `app <screen>`; with `--json` it is an array of `{ "app": true, "screen": "..." }`.
Without `--app`, selection and parity retain the existing game interface and behavior.
