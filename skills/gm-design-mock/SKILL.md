---
name: gm-design-mock
description: Use on a ticket labelled phase:mock, the first step of gm-design-loop. Make the cheapest thing the creator can judge (image mocks with Codex image generation through gm-image-mock and the mock broker, built from real pack assets; rough sound takes; a clip or paper mock of the gameplay) and post it for review.
---

# Mock (`phase:mock`, effort low)

Follow `gm-design-loop` for every turn; this skill adds only what the mock step does.

- **Tool:** always Codex image generation, through `gm-image-mock` and the mock broker (`request-mock.py`). The broker
  refuses a mock with fewer than two pack or set references or the game logo, so attach the scene's real pack assets,
  in the game's style and camera.
- **Deliver:** about ten options the creator can judge: image mocks, rough sound takes, a clip or paper mock of the
  gameplay. Each one is built from the real concept, cast and screen.
- **Never:** production code, game source changes, hand-coded SVG logos, generic stand-ins.
- **`gm check` gate:** a `lane:creative phase:mock` PR may not change game source (`games/<slug>/src`, `src/`), and
  every mock image needs its request-mock record with pack refs.
- A mock is a reference for the next step, never implementation source.
