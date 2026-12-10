(() => {
  function init() {
    const hero = document.querySelector(".hero");
    const features = document.querySelector(".features");
    const mark = document.querySelector(".docs-background-mark");
    if (!hero || !features || !mark || !document.body.classList.contains("entry-page")) return;
    const wings = [...mark.querySelectorAll("[data-wing] path")].map((path) => {
      const outline = path.getAttribute("d");
      return { path, outline, points: (outline.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number) };
    });
    if (wings.length !== 2) return;

    const trails = [...mark.querySelectorAll("[data-trail]")].flatMap((group) => {
      const ink = group.querySelector("rect");
      const wake = group.querySelector("path");
      if (!ink || !wake) return [];
      const [x, y, width, height] = ["x", "y", "width", "height"].map((attr) =>
        Number(ink.getAttribute(attr)),
      );
      return [{ ink, wake, x, y: y + height / 2, width, height }];
    });

    // Rotate each paper facet around its fold spine and project it back onto the SVG.
    // The shared tip (120, 180) is fixed, and the original path is used at rest.
    const radians = Math.PI / 180;
    const axisX = Math.sin(17 * radians);
    const axisY = -Math.cos(17 * radians);
    function foldWing({ path, outline, points }, angle) {
      if (angle === 0) {
        path.setAttribute("d", outline);
        return;
      }
      const sin = Math.sin(angle * radians);
      const cos = Math.cos(angle * radians);
      let d = "";
      for (let i = 0; i < points.length; i += 2) {
        const x = points[i] - 120;
        const y = points[i + 1] - 180;
        const along = x * axisX + y * axisY;
        const cross = -x * axisY + y * axisX;
        const depth = cross * sin;
        const perspective = 420 / (420 - depth);
        const px = 120 + (along * axisX - cross * axisY * cos) * perspective;
        const py = 180 + (along * axisY + cross * axisX * cos) * perspective;
        d += `${i ? "L" : "M"}${px.toFixed(2)} ${py.toFixed(2)}`;
      }
      path.setAttribute("d", d + "Z");
    }

    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const narrow = matchMedia("(max-width: 768px)");
    const unit = (x) => Math.max(0, Math.min(1, x));
    const smooth = (x) => {
      const t = unit(x);
      return t * t * (3 - 2 * t);
    };
    const stroke = (x) => (x > 0 && x < 1 ? Math.sin(Math.PI * x) ** 2 : 0);
    function paintTrail(t) {
      for (const [i, { ink, wake, x, y, width, height }] of trails.entries()) {
        // Feed the wake from both wing strokes. Each line arrives a little later
        // and drifts independently rather than following the icon as a block.
        const lag = i * 0.014;
        const age1 = (t - 0.09 - lag) / 0.26;
        const age2 = (t - 0.38 - lag) / 0.27;
        const first = stroke(age1);
        const second = stroke(age2);
        const strength = first + second * 0.8;
        ink.setAttribute("opacity", (1 - smooth((t - 0.025) / 0.12)).toFixed(3));
        wake.setAttribute("opacity", (strength * 0.84).toFixed(3));
        if (!strength) {
          wake.removeAttribute("d");
          continue;
        }
        const flow = unit(first > 0 ? age1 : age2);
        const start = x + 49 * flow;
        const length = width * (0.5 + 0.34 * strength - 0.13 * flow);
        const center = y - flow * (5 + i * 3);
        const bend = (i === 1 ? -15 : 12) * strength;
        wake.setAttribute(
          "d",
          `M${start.toFixed(2)} ${center.toFixed(2)} C${(start + length * 0.29).toFixed(2)} ${(center + bend).toFixed(2)} ${(start + length * 0.68).toFixed(2)} ${(center - bend * 0.55).toFixed(2)} ${(start + length).toFixed(2)} ${(center - 5 * flow).toFixed(2)}`,
        );
        wake.setAttribute("stroke-width", (height * (0.57 + 0.31 * strength)).toFixed(2));
      }
    }
    let frame = 0;
    let travel = 1;
    let viewport = 1;
    let exit = 1;
    const tuning = ["--mark-y", "--mark-x", "--mark-scale", "--mark-opacity"];
    const paint = () => {
      frame = 0;
      if (!motion.matches) return;
      const scroll = Math.max(0, window.scrollY);
      const t = unit(scroll / travel);
      const compact = narrow.matches;
      // Two strokes with a slight phase lag between the wings, then a long glide.
      for (let i = 0; i < wings.length; ++i) {
        const phase = (t - 0.04 - i * 0.026) / 0.54;
        const a = stroke(phase * 2);
        const b = stroke((phase - 0.53) * 2);
        foldWing(wings[i], (a * 61 + b * 47) * (i ? -0.9 : 1));
      }
      paintTrail(t);
      mark.style.setProperty("--mark-y", `${t * Math.min(compact ? 260 : 500, viewport * 0.58)}px`);
      mark.style.setProperty("--mark-x", `${(compact ? 32 : 85) * smooth(t)}px`);
      mark.style.setProperty("--mark-scale", (1 - 0.5 * smooth(t)).toFixed(4));
      // Keep a solid mark through the first viewport; quieten it only near content.
      const base = compact ? 0.58 : 0.85;
      const clearCopy = 1 - (compact ? 0.83 : 0.35) * smooth((t - 0.18) / 0.42);
      mark.style.setProperty(
        "--mark-opacity",
        (base * clearCopy * (1 - smooth((scroll - exit) / 260))).toFixed(4),
      );
    };
    const measure = () => {
      viewport = window.innerHeight;
      const fold = hero.offsetHeight;
      travel = Math.max(fold + Math.min(features.offsetHeight * 0.65, 420), viewport);
      exit = Math.min(travel, fold + (narrow.matches ? 145 : 340));
      paint();
    };
    const schedule = () => {
      if (motion.matches && !frame) frame = requestAnimationFrame(paint);
    };
    const sync = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (motion.matches) measure();
      else {
        for (const wing of wings) foldWing(wing, 0);
        paintTrail(0);
        for (const name of tuning) mark.style.removeProperty(name);
      }
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("pageshow", sync);
    motion.addEventListener("change", sync);
    document.fonts?.ready.then(sync);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
