# External game adapter (`@gm/sdk/external`)

The adapter connects an existing browser game to OGM's SDK bridge. The game stays in its own editable repository and
uses its own pinned build and assets. This scaffold does not import a game, change its licence, or provide an engine.

Call `bootExternalGame({ manifest, adapter, build, canvas? })` from the game's entry point. The manifest declares the
OGM action names, touch control sets, keyboard bindings and presentation in the normal SDK format. `canvas`, when
supplied, lets the SDK read its keyboard mapping. The game supplies an `ExternalGameAdapter` with these hooks:

- `start({ host, firstFrame, isPaused, signal })` mounts the game. Call `firstFrame()` only after a visible game frame
  is drawn. Use `signal` to cancel asynchronous startup on disposal and check `isPaused()` after asynchronous work.
  Startup waits until an initial host save restore has finished.
- `pause()` must stop the actual simulation, its timers or workers and audio; `resume()` restarts them without a
  catch-up jump. Suppress the game's duplicate pause menu. `dispose()` releases the game's resources.
- `input.bindings` maps every declared action to a function that updates the engine for one player. The scaffold calls
  a binding when the value changes, including the neutral value on release. `input.release()` releases all held engine
  inputs on pause and disposal. `input.disableNativeReaders()` must disable the game's own keyboard and gamepad
  readers before startup and return a function restoring them on disposal: otherwise one press can reach the game twice.
  An optional declared button `input.pauseAction` opens the OGM pause menu on a host that supports it. If the host does
  not provide pause, that action is sent to its binding when one is supplied. Escape is reserved by the host.
- Optional `settings` and `viewport` hooks receive host updates. An optional `save` supplies a non-negative integer
  `version`, synchronous `serialize` and `restore` hooks. Set `manifest.saves` only when those hooks exist. They must
  restore before the engine reads its state; native asynchronous or large/multi-file saves need the separate imported
  saves work (#1386), not an invented conversion here.

The SDK sends the regular manifest-ready handshake as soon as it mounts; `load.frame` and `load.done` wait for the
adapter's first-frame callback. The scaffold declares `external-game` and an empty editor surface. The editor retains
the preview and conversation rather than suggesting unsupported object controls. Later integrations can expose real
editing capabilities through their own game module.

A shim must be verified with its actual game: check that one controller press causes one action, Escape and Start open
only the host pause, simulation and audio stay frozen while paused, resuming releases stale input, the first visible
frame appears, and closing/reopening the game leaves no live workers or listeners. These are game-specific obligations;
the scaffold cannot prove an arbitrary engine's hooks are correct. Pointer-driven strategy controls, native storage
redirection, threaded runtimes and asynchronous world saves require their respective family/host integrations.
