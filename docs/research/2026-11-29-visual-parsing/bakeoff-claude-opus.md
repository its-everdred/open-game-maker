I'm working from a 197×1470 px JPEG, so all measurements are estimates in image pixels. Divide by 2 or 3 for CSS px if this is a @2x or @3x capture. Colours are approximate because of JPEG compression.

## Canvas
- **Background:** flat near-black, about `#1b1b1b`, with no gradient.
- **Column:** every control is centred on x ≈ 94 and is 144 px wide (x 22 to 166).

## Shared "button" material (all four containers)
- **Fill:** solid dark grey, about `#232323`, only a few shades lighter than the background. Any gradient is very faint: the top is perhaps 1–2% lighter than the bottom.
- **Rim:** a thin 1–1.5 px hairline that is lighter than the fill, about `#3a3a3a` or `rgba(255,255,255,0.10–0.14)`. It is not even all the way round:
  - **Top curve:** brightest, about `rgba(255,255,255,0.18)`, like a specular rim catching light from above.
  - **Bottom curve:** a second, weaker light rim, about `rgba(255,255,255,0.10)`. This reads as glass refraction rather than a plain border.
  - **Left and right sides:** dimmest, about `rgba(255,255,255,0.06–0.08)`. On the tall pills the straight sides almost disappear into the fill.
- **Outer shadow / separation:** a very soft dark halo just outside the rim, about `0 0 0 1px rgba(0,0,0,0.4)` plus perhaps `0 2px 8px rgba(0,0,0,0.35)`. It barely shows against this background.
- **Inner treatment:** there are no visible inner glows or noise, and no hard specular blob. The fill looks matte.

Suggested CSS approximation:
```css
background: linear-gradient(#252525, #212121);
border: 1px solid rgba(255,255,255,0.08);
box-shadow:
  inset 0 1px 0 rgba(255,255,255,0.14),   /* top rim highlight */
  inset 0 -1px 0 rgba(255,255,255,0.07),  /* weaker bottom rim */
  0 0 0 0.5px rgba(0,0,0,0.5),
  0 2px 8px rgba(0,0,0,0.3);
```

## 1. Back button
- **Shape:** a circle 144 px in diameter, spanning y 12 to 156.
- **Icon:** a left chevron "<" in white, about `#f4f4f4`.
  - It is about 34 px wide by 50 px tall, with a stroke of about 7 px.
  - It has round caps and a round join.
  - It sits slightly left of centre, at about x 72–106.

## 2. Progress button
- **Shape:** a circle 144 px in diameter, spanning y 192 to 336. The gap from the button above is about 36 px.
- **Ring:** about 90 px outer diameter, centred in the button, with a stroke of about 8 px.
  - **Track:** mid-grey, about `#4a4a4a`.
  - **Progress arc:** soft blue, about `#6aa9f2`.
    - It starts at 12 o'clock and runs clockwise to roughly 6 o'clock, which is about 49–50% of the circle.
    - Its ends are rounded.
- **Label:** "49" centred, in white `#ececec`, at about 24 px semibold with tabular figures.

## 3. Pill A (two items)
- **Shape:** 144 × 298 px capsule, spanning y 372 to 670, with radius 72 px (fully rounded ends).
- **Icons:**
  - **Pull-request / branch icon:** centred at about y 445, about 52 px square. It is white, with an outline stroke of about 5 px. It shows two hollow circles at the bottom (x ≈ 75 and 112, about 14 px across) and one at the top left, plus a curved arrow at the top right.
  - **Ellipsis "•••":** centred at about y 600. Three white dots, each about 13 px across, spaced about 26 px centre to centre.
- **Dividers:** none between the items.

## 4. Pill B (four items, segmented)
- **Shape:** 144 × 618 px capsule, spanning y 780 to 1398, with radius 72 px. The gap from Pill A is about 110 px.
- **Item pitch:** about 155 px. Icon centres sit at y ≈ 855, 1010, 1166 and 1320.
- **Inactive icons:** solid fills in muted grey, about `#9a9a9a`, each about 56–60 px.
  - **Chat:** two overlapping speech bubbles. The back one is larger, at the upper left, and the bubble tails point down.
  - **Tray / archive:** a horizontal bar on top and a tapered bucket below with rounded corners.
  - **Duplicate:** two rounded rectangles, the front one rotated about −8° and the back one about +5°.
- **Selected item (third, "code"):**
  - **Highlight:** a filled circle about 132 px in diameter, spanning x 28–160 and y 1100–1232. It is inset about 6 px from the pill edges, in a lighter grey of about `#3b3b3b`.
  - **Highlight edges:** no rim of its own and no visible shadow, possibly with a very faint top highlight.
  - **Icon:** a white rounded square, `#f5f5f5`, about 54 px with a corner radius of about 10 px. Inside it is a dark "<>" glyph, about `#2a2a2a`, roughly 24 px wide with a bold stroke of about 4 px.
  - **Colour change:** the selected state switches the icon colour from grey to white.

## Per-edge summary
| Edge | Effect |
|---|---|
| Top arc | brightest hairline highlight |
| Bottom arc | secondary, dimmer highlight |
| Straight sides | nearly invisible rim |
| Outside | faint dark halo or shadow |
| Fill | flat, at most a 1–2% top-to-bottom gradient |
