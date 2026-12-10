# Vize homepage with articulated wings

[Prototype source](https://github.com/nglmercer/vize/tree/design/docs-wing-rig) · [Scroll clip](./scroll.mp4) · [Flight frames](./motion-frames.png)

[Desktop](./desktop.png) · [Explore during the scroll](./explore.png) · [Mobile, dark](./mobile.png) · [Full page](./fullpage.png)

The original SVG supplies both wing faces and the three trail lines. At rest
the path data is unchanged. On scroll the faces fold around the shared tip,
with a short phase offset, before opening for the glide. The mark is purely
decorative. With reduced motion it stays static and scrolls away with the hero.

The first screen keeps the original warm palette, headline, and mark. Explore,
the toolchain table, migration, support status, author information, and sponsors
remain below the fold where they exist in the original content. No dependency
or WebGL renderer was added.

Verified a sampled Ox Content build (80 routes), 34 theme tests, and Chromium
at 320, 390, 844, and 1440 CSS pixels. Checked the original rest pose, two
distinct wing strokes, the common pivot, reduced motion,
keyboard bypass and search focus return. There were no automated axe violations
in 20 sampled page states and four open-search states; this is not a full audit
or a verification of the production build.

## Animated wake

[Updated scroll clip](./wake/scroll.mp4) · [Four motion frames](./wake/frames.png) · [Mid-flight close view](./wake/mid-flight.png)

At rest the three original lines remain intact. During each wing stroke, curved
gusts grow in sequence, drift apart, and dissolve. They clear for the glide.
Reduced motion restores the static logo. The new test checks both strokes,
staggering, and the return to the original artwork (35 theme tests in total).
