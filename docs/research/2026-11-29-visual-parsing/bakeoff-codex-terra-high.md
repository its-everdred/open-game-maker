The screenshot is approximately **197 × 1470 px**. Everything is arranged on a single vertical centerline at roughly **x = 94 px**. The controls use a nearly black, subtly shaded material with a thin, uneven rim and a soft inner glow. The values below are visual estimates from the screenshot.

## Background

- Solid or nearly solid charcoal black, approximately **`#151515`**.
- No visible texture, pattern, blur, or strong gradient.
- The controls sit directly on this background, with generous vertical gaps.

## Shared control material

All four outer controls—the two circles and two tall capsules—share the same treatment:

- **Fill:** near-black, approximately `#171717` to `#1b1b1b`. The center is very dark, with slight lightening near portions of the perimeter.
- **Outer outline:** roughly **1–2 px**, almost black (`#080808` to `#101010`), most visible on the left and right edges. This creates a crisp silhouette against the background.
- **Inner rim:** a faint gray line just inside the outline. It is strongest along the **top arc**, where it reaches approximately `#383838`–`#444444`; it fades substantially along the sides.
- **Bottom edge:** a soft gray highlight, approximately `#333333`–`#3b3b3b`, especially visible across the lower curve. It is broader and blurrier than the top rim.
- **Sides:** mostly dark, with a subtle lighter inner strip and a dark outer edge. The left edge appears slightly more defined than the right in places.
- **Shading:** a very restrained inset gradient or inner shadow gives the surfaces a shallow, rounded, slightly convex appearance. There is no bright glass shine or sharp specular streak.
- **External shadow:** a narrow, soft black shadow around the perimeter, approximately **2–4 px** in spread/blur. It is most apparent below and beside the controls.

A useful CSS approximation for the shared surface would start with a near-black fill, a 1 px dark border, a faint top inset highlight, a softer bottom inset highlight, and a small black outer shadow.

## Back button

- Outer circle: approximately **146 × 146 px**, from **x 21 to 167**, **y 11 to 157**.
- Fully round, with the shared dark material.
- White left-pointing chevron centered inside.
- Chevron spans roughly **x 74–106**, **y 56–113**.
- Two straight strokes meet at the left point; the ends are rounded.
- Stroke width approximately **8 px**, color near **`#f7f7f7`**.
- The chevron is slightly left of the circle’s center visually, as is typical for a back icon.
- There is no visible text or separate icon background.

## Progress button

- Outer circle: approximately **146 × 146 px**, from **x 21 to 167**, **y 192 to 338**.
- Same fill, outline, rim, and bottom highlight as the back button.
- A centered circular progress track sits inside, approximately **90 × 90 px**, centered around **(94, 265)**.
- Track stroke: about **7–8 px**, dark gray around **`#414141`**.
- The inactive track is visible around the full circle, including behind the colored segment.
- Active segment: bright light blue, approximately **`#58b1f8`**.
  - Begins near the **12 o’clock** position and travels clockwise down the right side.
  - Ends near the **6 o’clock** position, representing about half a circle.
  - Both ends are rounded.
  - The blue stroke is about **8 px** thick.
- Center label: **“49”**, white or very light gray, approximately **28–30 px**, medium-weight sans serif.
- The numeral is centered within the ring, with no percent sign.

## Upper capsule: branch and more controls

- Outer capsule: approximately **146 px wide × 300 px tall**, from **x 21 to 167**, **y 372 to 672**.
- Corner radius is approximately **73 px**, producing semicircular top and bottom ends with nearly straight sides.
- The top and bottom curves carry the same faint gray highlights as the circular buttons.
- The capsule contains two vertically separated white icons, with no divider line.

**Branch icon:**

- Located in the upper portion, roughly **x 67–120**, **y 418–472**.
- White outline graphic, approximately **4–5 px** stroke, with rounded joins and ends.
- Left side consists of a vertical line connecting two hollow circular nodes.
  - Top circle centered approximately at **(76, 427)**.
  - Bottom circle centered approximately at **(76, 462)**.
  - Each node has an outside diameter of about **19 px**, with a dark interior matching the capsule.
- Right side has another hollow circle centered approximately at **(111, 462)**.
- A vertical line rises from the right node, bends left near the top, and ends in a small left-pointing arrow near **(94, 427)**.
- The icon is visually centered horizontally.

**More icon:**

- Three equal white dots in a horizontal row near **y = 600 px**.
- Dot centers approximately **x = 70, 94, 117 px**.
- Each dot is approximately **13 px** in diameter.
- Color near **`#f7f7f7`**.
- No enclosing selection background.

## Lower capsule: four-item toolbar

- Outer capsule: approximately **146 px wide × 619 px tall**, from **x 21 to 167**, **y 780 to 1399**.
- Corner radius approximately **73 px**.
- The top and bottom ends are semicircular; the side edges are almost vertical.
- Same dark material, subtle top rim, nearly black side outline, and diffuse lower highlight.
- Four icons are stacked vertically along the same centerline.
- Unselected icons are medium gray, approximately **`#a5a5a5`**.
- The third item is selected and has a large gray circular background.

**Conversation icon:**

- Rough bounds **x 64–125**, **y 825–884**.
- Two overlapping filled speech bubbles in medium gray.
- Upper-left bubble is larger, approximately **47 × 48 px**, with a rounded dome and a small tail at its lower-left edge.
- Lower-right bubble is smaller, approximately **34 × 35 px**, with a short tail extending toward the lower right.
- A dark gap or dark outline separates the overlapping shapes, so they remain visually distinct.
- No interior lines or text.

**Container icon:**

- Rough bounds **x 67–121**, **y 981–1042**.
- Medium-gray, filled container shape with a wider rounded top and gently tapered sides.
- Body roughly **53 px wide × 39 px tall**, with rounded lower corners.
- Above the body are two separate horizontal rounded bars:
  - Upper bar approximately **30 × 4 px**.
  - Lower bar approximately **45 × 5 px**.
- Small dark gaps separate the bars and the container body.

**Selected code icon:**

- Selection background: a flat or very subtly shaded circle approximately **132 × 132 px**, from **x 28 to 160**, **y 1101 to 1233**.
- Fill approximately **`#3a3a3a`**; no obvious border.
- Centered on it is a nearly white rounded square, approximately **54 × 54 px**, from **x 67 to 121**, **y 1140 to 1194**.
- Square corner radius approximately **11–12 px**; fill near **`#f7f7f7`**.
- Inside are two dark-gray opposing angle brackets, forming a code symbol:
  - Color approximately **`#424242`**.
  - Stroke approximately **5 px**, with rounded ends and joins.
  - The left bracket points left and the right bracket points right.
  - No slash between them.

**Overlapping-cards icon:**

- Rough bounds **x 65–124**, **y 1292–1353**.
- Two filled medium-gray rounded rectangles overlap at slight opposing rotations.
- Rear card sits higher and to the right, tilted clockwise; it is roughly **34 × 49 px** with a radius around **8 px**.
- Front card sits lower and to the left, tilted slightly counterclockwise; it is roughly **35 × 47 px** with similarly rounded corners.
- A dark gap or outline separates the overlapping cards.
- Both cards are the same general gray as the other unselected icons.

The visible image ends shortly below the lower capsule, leaving approximately **70 px** of dark background beneath it.