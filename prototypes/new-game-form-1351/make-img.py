"""Rebuild img/ (480x360 option thumbnails) from the rights-gated asset library.

Pack media is not committed. Run from the core checkout root:
  ~/.local/share/ogm/forge-venv/bin/python prototypes/new-game-form-1351/make-img.py <out-dir>
then copy <out-dir> to canvas/img/ and pages/img/ (both are git-ignored by name here).
"""
import os
import sys

from PIL import Image

OUT = sys.argv[1]
A = 'assets-local/'
R = A + 'sets/smallscaleint/showcase/v4/out/qa/'
PR = A + 'review/pack-renders/'
# name -> (source, optional crop box as fractions of width/height)
SOURCES = {
    'look-ssi': (R + '3-town/storyStart.region.png', None),
    'look-pixel': (A + 'review/pixel-preview/kaykit-dungeon-pack/lineup-environment.png', (0, 0, 1, 0.6)),
    'look-stylized': (PR + 'athens/athens-overview.png', None),
    'look-realistic': (PR + 'leartes-abandoned-village/leartes-abandoned-village-street.png', None),
    'look-lowpoly': (A + 'packs/kenney-mini-forest/icon.png', (0.05, 0.05, 0.95, 0.85)),
    'cam-iso': (R + '0-fantasy/storyStart.region.png', None),
    'cam-topdown': (A + 'packs/0x72-dungeontileset-ii/icon.png', (0, 0, 1, 0.7)),
    'cam-side': (A + 'packs/kenney-platformer-pack-medieval/icon.png', (0.15, 0.1, 0.85, 0.8)),
    'cam-third': (PR + 'hivemind-medieval-kingdom/hivemind-medieval-kingdom-bridge.png', None),
    'cam-first': (PR + 'gothic-cathedral/gothic-cathedral-still-entrance.png', None),
    'set-fantasy': (R + '1-desert/storyStart.region.png', None),
    'set-modern': (R + '4-modern-zombie/storyStart.region.png', None),
    'set-post': (R + '5-zombie-city/storyStart.region.png', None),
    'set-horror': (R + '7-graveyard/storyStart.region.png', None),
    'set-scifi': (A + 'packs/kenney-isometric-space-interior/icon.png', (0.15, 0.1, 0.85, 0.85)),
    'set-pirate': (A + 'packs/kenney-isometric-watercraft/icon.png', (0.25, 0.2, 0.75, 0.75)),
    'set-western': (A + 'packs/kenney-desert-shooter-pack/icon.png', (0.15, 0.1, 0.85, 0.85)),
    'set-fantasy-3d': (PR + 'hivemind-medieval-kingdom/hivemind-medieval-kingdom-castle.png', None),
    'set-horror-3d': (PR + 'hivemind-dark-fantasy-graveyard/hivemind-dark-fantasy-graveyard-gate.png', None),
    'set-post-3d': (PR + 'hivemind-destroyed-buildings/hivemind-destroyed-buildings-block.png', None),
    'set-modern-3d': (PR + 'vintage-room/vintage-room-desk-9x16.png', None),
}

os.makedirs(OUT, exist_ok=True)
for name, (src, box) in SOURCES.items():
    im = Image.open(src).convert('RGB')
    w, h = im.size
    if box:
        im = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
        w, h = im.size
    if w / h > 4 / 3:
        nw = int(h * 4 / 3)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w * 3 / 4)
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im.resize((480, 360), Image.LANCZOS).save(os.path.join(OUT, name + '.jpg'), quality=84)
