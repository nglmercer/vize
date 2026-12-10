import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("./mark-motion.js", import.meta.url), "utf8");
const logo = readFileSync(new URL("../../assets/logo.svg", import.meta.url), "utf8");
const original = [...logo.matchAll(/<path d="([^"]+)"/g)].map((match) => match[1]);

function mount() {
  const paths = [...original];
  const style = new Map();
  const lines = [
    [0, 0, 150, 4],
    [20, 25, 100, 3],
    [10, -25, 80, 2],
  ].map((coords) => {
    function element(initial) {
      const attributes = new Map(Object.entries(initial));
      return {
        getAttribute: (name) => attributes.get(name),
        setAttribute: (name, value) => attributes.set(name, value),
        removeAttribute: (name) => attributes.delete(name),
      };
    }
    const [x, y, width, height] = coords;
    const ink = element({ x, y, width, height });
    const wake = element({ opacity: "0" });
    return { ink, wake, querySelector: (tag) => (tag === "rect" ? ink : wake) };
  });
  const handlers = new Map();
  const frames = new Map();
  let nextFrame = 0;
  const context = {
    window: {
      innerHeight: 900,
      scrollY: 0,
      addEventListener: (type, listener) => handlers.set(type, listener),
    },
    document: {
      readyState: "complete",
      body: { classList: { contains: () => true } },
      querySelector: (selector) =>
        ({
          ".hero": { offsetHeight: 801 },
          ".features": { offsetHeight: 650 },
          ".docs-background-mark": {
            querySelectorAll: (selector) =>
              selector === "[data-trail]"
                ? lines
                : paths.map((_, i) => ({
                    getAttribute: () => paths[i],
                    setAttribute: (_, outline) => (paths[i] = outline),
                  })),
            style: {
              setProperty: (name, value) => style.set(name, value),
              removeProperty: (name) => style.delete(name),
            },
          },
        })[selector],
    },
    matchMedia: (query) => ({
      get matches() {
        return query.includes("no-preference") && state.motion;
      },
      addEventListener: (_, listener) => handlers.set("motion", listener),
    }),
    requestAnimationFrame(callback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  };
  const state = { motion: true };
  runInNewContext(script, context);
  return {
    paths,
    lines,
    style,
    frames,
    queueScroll(y) {
      context.window.scrollY = y;
      handlers.get("scroll")();
    },
    tick() {
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback();
    },
    reduce() {
      state.motion = false;
      handlers.get("motion")();
    },
  };
}

test("both wings change shape around their shared tip and return to the original at rest", () => {
  const view = mount();
  assert.equal(original.length, 2);
  assert.deepEqual(view.paths, original);
  assert.equal(view.frames.size, 0);
  view.queueScroll(210);
  view.queueScroll(215);
  assert.equal(view.frames.size, 1);
  view.tick();
  assert.equal(view.frames.size, 0);
  for (const [i, outline] of view.paths.entries()) {
    assert.notEqual(outline, original[i]);
    assert.match(outline, /L120\.00 180\.00/);
  }
  const folded = [...view.paths];
  view.queueScroll(560);
  view.tick();
  assert.notDeepEqual(view.paths, folded);
  view.queueScroll(0);
  view.tick();
  assert.deepEqual(view.paths, original);
});

test("reduced motion resets the shape and stops scheduling frames", () => {
  const view = mount();
  view.queueScroll(215);
  view.tick();
  assert.notDeepEqual(view.paths, original);
  view.queueScroll(430);
  assert.equal(view.frames.size, 1);
  view.reduce();
  assert.deepEqual(view.paths, original);
  assert.equal(view.style.size, 0);
  assert.equal(view.frames.size, 0);
  view.queueScroll(1050);
  assert.equal(view.frames.size, 0);
});

test("three trail strokes curve and drift in sequence, then clear on the glide", () => {
  const view = mount();
  const read = (type, attr) => view.lines.map((line) => line[type].getAttribute(attr));
  assert.deepEqual(read("ink", "opacity"), ["1.000", "1.000", "1.000"]);
  const draw = (y) => {
    view.queueScroll(y);
    view.tick();
  };
  draw(255);
  const first = read("wake", "d");
  for (const d of first) assert.match(d, /^M.* C/);
  assert.equal(new Set(read("wake", "opacity")).size, 3);
  draw(315);
  for (const [i, d] of read("wake", "d").entries()) assert.notEqual(d, first[i]);
  draw(610);
  assert.ok(read("wake", "opacity").every((x) => Number(x) > 0));
  draw(1000);
  assert.deepEqual(read("wake", "d"), [undefined, undefined, undefined]);
  draw(610);
  view.reduce();
  assert.deepEqual(read("wake", "opacity"), ["0.000", "0.000", "0.000"]);
  assert.deepEqual(read("ink", "opacity"), ["1.000", "1.000", "1.000"]);
});
