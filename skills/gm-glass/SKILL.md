---
name: gm-glass
description: Apply the approved OGM Glass system when changing the Open Game Maker web shell, menus, editor chrome, or app screens; it does not govern game-owned art or HUDs.
---

# OGM Glass web work

Open `prototypes/ogm-glass/index.html` and inspect the relevant approved artboard. Read `docs/design/ogm-glass/tokens.json`, `components.md`, `screens.md`, and `glass.css` for its implementation contract. Load the existing [impeccable skill](../vendor/impeccable/impeccable/SKILL.md) for the web work; the approved artboard and creator decisions control the visual result. Do not create a competing design system or change a game's own art to match app chrome.

Use the shared Glass components and generated tokens for new or changed app surfaces. Keep content and states aligned with the relevant artboard. Compare captures with the approved artboard and inspect details at phone and desktop sizes. When a real device or build is unavailable, record the exact post-deploy check under `## Local tests` instead of claiming it ran.

Kevin's later single-accent decision supersedes the older prototype colours: chat uses blue for its interactive elements and messages, including where an older artboard shows green or purple. Apply the same one-accent rule to each other context.
