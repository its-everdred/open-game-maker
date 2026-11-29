The screenshot is **197 × 1470 px**. It shows four separate, vertically aligned controls on a nearly black background. All dimensions and colors below are visual estimates; the screenshot is slightly soft, so the smallest edge and shadow details are approximate.

## Overall composition

- Background: almost uniform charcoal, approximately `#151515` to `#171717`. There is a very subtle lighter haze around the controls, but no obvious texture.
- All four controls share a horizontal center near **x = 94 px**.
- Their outer width is approximately **146 px**, spanning **x = 21–167 px**.
- Vertical positions:
  - Back button: **y = 12–157 px**
  - Progress button: **y = 192–338 px**
  - Branch/more pill: **y = 373–672 px**
  - Four-icon toolbar: **y = 780–1398 px**
- The surfaces are dark, subtly convex charcoal. They are defined mostly by a thin illuminated upper rim, a darker outer edge, and a faint lower-edge highlight. None has a bright outline or a strong floating shadow.

## Shared control material

A close CSS approximation for the circular and pill-shaped outer shells would use:

```css
.control {
  background:
    linear-gradient(
      180deg,
      #202020 0%,
      #191919 13%,
      #171717 50%,
      #191919 88%,
      #202020 100%
    );
  border: 1px solid #090909;
  box-shadow:
    inset 0 1px 1px rgba(255,255,255,.12),
    inset 1px 0 1px rgba(255,255,255,.025),
    inset -1px 0 1px rgba(255,255,255,.025),
    inset 0 -2px 2px rgba(255,255,255,.10),
    0 1px 2px rgba(0,0,0,.45);
}
```

The screenshot’s material has these edge differences:

- **Top:** a thin gray highlight follows the curve, brightest close to the center of the top arc. It fades down the shoulders.
- **Sides:** almost black outer outline, with only a very faint inner gray line. The straight sides of the pills are especially dark and restrained.
- **Bottom:** a slightly broader, soft gray inner highlight follows the bottom arc. It is more noticeable than the side highlights, but still muted.
- **Outside:** a narrow black outline and very soft shadow separate the controls from the background. There is no large, distinct drop shadow.
- **Interior:** the center is close to `#181818`; the top and bottom edges appear a few RGB values lighter. Avoid a glossy white reflection or a strongly metallic bevel.

## 1. Back button

- Circular shell, approximately **146 × 145 px**.
- Center: approximately **(94, 84)**.
- Border radius: `50%`.
- The shell’s rim and fill follow the shared material above.
- Centered white left-pointing chevron:
  - Approximate visible bounds: **x = 73–106 px**, **y = 56–113 px**.
  - Stroke: approximately **7–8 px**, off-white around `#f5f5f5`.
  - Rounded line caps and joins.
  - Shape: upper-right endpoint near `(102, 60)`, vertex near `(77, 84)`, lower-right endpoint near `(102, 109)`.
  - It is an open chevron, with no enclosing circle or shaft.

## 2. Progress button

- Circular shell, approximately **146 × 146 px**, centered around **(94, 265)**.
- Same dark surface and rim as the back button.
- Centered circular progress indicator:
  - Outer diameter approximately **90 px**; bounds roughly **x = 49–139 px**, **y = 219–310 px**.
  - Ring stroke approximately **8 px**.
  - Track: dark medium gray, approximately `#484a4b`.
  - Progress: bright light blue, approximately `#55abf5` to `#63b5ff`.
  - Both visible ends of the blue arc are rounded.
  - Blue starts at **12 o’clock**, travels clockwise around the right half, and ends just past **6 o’clock**. It occupies about **49–50%** of the circumference.
  - The rest of the ring is gray, visible around the left side.
- Center label:
  - Text: `49`, without a percent sign.
  - Off-white, approximately `#f1f1f1`.
  - Sans-serif, roughly **28–29 px**, medium or semibold weight.
  - Centered at approximately `(94, 265)`.

An SVG circle with rounded stroke caps is the most reliable way to reproduce the ring; a CSS `conic-gradient` would need separate rounded end caps.

## 3. Branch / more pill

- Vertical capsule approximately **146 × 299 px**.
- Bounds: **x = 21–167 px**, **y = 373–672 px**.
- Radius approximately **73 px**: semicircular ends with straight vertical sides.
- Same dark material, black outer rim, subtle top highlight, and soft bottom inner highlight.
- Two white symbols are centered horizontally, with generous vertical separation.

### Branch symbol

- Approximate visible bounds: **x = 67–121 px**, **y = 418–473 px**.
- White/off-white stroke, approximately **4–5 px**, with rounded ends and joins.
- Looks like a branching or version-control icon:
  - Left vertical stem at approximately **x = 76 px**, running from about **y = 432 to 454 px**.
  - Hollow circular nodes at approximately `(76, 428)` and `(76, 462)`, each about **15–17 px** in outer diameter.
  - Right hollow node centered near `(111, 462)`, also about **16 px** across.
  - Right stem rises from that node to approximately `y = 436`, then curves left toward approximately `(97, 428)`.
  - A short left-pointing arrowhead at the upper end points toward roughly `(93, 428)`.
- The node interiors show the dark control fill.

### More symbol

- Three equally sized filled white dots on one horizontal line.
- Centers approximately **(70, 601)**, **(94, 601)**, and **(117, 601)**.
- Each dot approximately **12–13 px** in diameter.
- Fill around `#f5f5f5`.
- Dot center spacing approximately **23–24 px**.

## 4. Four-icon toolbar

- Tall vertical capsule approximately **146 × 618 px**.
- Bounds: **x = 21–167 px**, **y = 780–1398 px**.
- Radius approximately **73 px**.
- Same dark shell and edge treatment, with a subtly brighter lower arc.
- Four icon positions are centered near **x = 94 px**, at approximately:
  1. **y = 854 px**
  2. **y = 1012 px**
  3. **y = 1167 px**
  4. **y = 1323 px**
- The first, second, and fourth icons are muted gray, approximately `#a0a0a0`. The third is selected and white.

### First icon: overlapping conversation bubbles

- Approximate bounds: **x = 64–124 px**, **y = 825–883 px**.
- Two overlapping solid gray speech bubbles:
  - Larger bubble behind and to the upper left, roughly **46 × 48 px**. It has a rounded head and a short lower-left tail.
  - Smaller bubble in front and to the lower right, roughly **34 × 34 px**, with a short lower-right tail.
- A dark curved gap separates the two shapes, following the smaller bubble’s upper-left contour.
- No visible strokes; this reads as a filled silhouette.

### Second icon: lidded container

- Approximate bounds: **x = 67–121 px**, **y = 981–1042 px**.
- Muted gray filled silhouette.
- Container body:
  - Begins near `y = 1004 px`, about **53 px** wide.
  - Rounded upper corners and tapered sides, narrowing slightly toward the bottom.
  - Rounded bottom corners; bottom near `y = 1042 px`.
- Two short horizontal rounded bars above it:
  - Lower bar approximately **45 × 4 px**, centered near `y = 995 px`.
  - Upper bar approximately **29 × 4 px**, centered near `y = 983 px`.
- Bars have fully rounded ends.

### Third icon: selected code control

- Selection background: a flat or nearly flat dark-gray circle, approximately **132–134 px** in diameter, centered at **(94, 1167)**.
- Approximate bounds: **x = 28–161 px**, **y = 1101–1234 px**.
- Fill approximately `#383838` to `#3b3b3b`; no visible border.
- White rounded square centered inside:
  - Approximately **54 × 54 px**, bounds **x = 67–121 px**, **y = 1140–1194 px**.
  - Corner radius approximately **10–11 px**.
  - Fill approximately `#f8f8f8`.
- Dark code glyph inside:
  - Two opposing angle marks, `‹ ›`, centered within the square.
  - Dark gray around `#3a3a3a`.
  - Stroke approximately **5–6 px**, with rounded caps and joins.
  - Each mark is approximately **11 × 16 px**; gap between them approximately **8–10 px**.
  - No slash between the marks.

### Fourth icon: overlapping cards

- Approximate bounds: **x = 64–124 px**, **y = 1293–1353 px**.
- Two solid muted-gray rounded rectangles, tilted slightly:
  - Rear/right card begins around `(89, 1293)`, approximately **33 × 49 px**, tilted clockwise around **5–7°**. Its lower-left portion is obscured.
  - Front/left card begins around `(65, 1306)`, approximately **37 × 47 px**, tilted counterclockwise around **5–7°**.
- Corner radii approximately **7–8 px**.
- A dark separation line or gap is visible where the cards overlap.

For the closest match, use SVG paths for the four pictograms and the branch symbol. CSS is well suited to the shells, rims, dots, selected circle, and rounded square; the icons’ contours and the progress arc are more precise as vector shapes.