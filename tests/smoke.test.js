import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Headless smoke test: actually execute the page scripts against a
// minimal DOM stub, then drive the real path — menu loads, Play
// starts the game, frames run, dev-mode victory, tap back to lobby,
// settings reopen. Source-text checks cannot catch a script that
// throws while the menu loads; this can.

class El {
  constructor(id = "") {
    this.id = id;
    this.children = [];
    this.style = {};
    this.handlers = {};
    this.onclick = null;
    this.textContent = "";
    this.className = "";
    const classes = new Set();
    this.classList = {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      toggle: (c, force) => force ? classes.add(c) : classes.delete(c),
      contains: c => classes.has(c),
    };
  }
  set innerHTML(v) { if (v === "") this.children = []; this._html = v; }
  get innerHTML() { return this._html || ""; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  fire(type, event = {}) {
    for (const fn of this.handlers[type] || [])
      fn({ preventDefault() {}, target: this, currentTarget: this, ...event });
  }
  click() { if (this.onclick) this.onclick({ currentTarget: this }); }
  closest() { return null; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 118, height: 118 }; }
  getContext() { return ctxStub; }
}

const ctxStub = new Proxy({}, {
  get: (t, prop) => {
    if (prop === "createLinearGradient") return () => ({ addColorStop() {} });
    if (!(prop in t)) t[prop] = () => {};
    return t[prop];
  },
  set: (t, prop, v) => { t[prop] = v; return true; },
});

const elements = new Map();
const el = id => {
  if (!elements.has(id)) elements.set(id, new El(id));
  return elements.get(id);
};
const windowHandlers = {};
// Music stays ON so the smoke path exercises the HTMLAudioElement
// music (v2.1.0); sound effects stay off.
const store = new Map([["ab-sound", "off"]]);
const audioInstances = [];
globalThis.Audio = class {
  constructor() { this.paused = true; this.currentTime = 0; audioInstances.push(this); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
};
let rafCallback = null;

globalThis.document = {
  getElementById: el,
  createElement: () => new El(),
  addEventListener() {},
  body: new El("body"),
  fullscreenElement: null,
};
globalThis.window = {
  addEventListener: (type, fn) => { (windowHandlers[type] ||= []).push(fn); },
  scrollTo() {},
  AudioContext: class {
    constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; }
    resume() {}
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start() {} }; }
    createOscillator() {
      return { type: "", frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
               connect() { return this; }, start() {}, stop() {} };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
               connect() { return this; } };
    }
    createBiquadFilter() { return { type: "", frequency: { value: 0 }, connect() { return this; } }; }
  },
};
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
};
globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; } };
globalThis.screen = { orientation: null };
globalThis.requestAnimationFrame = cb => { rafCallback = cb; };

function runFrames(count, startAt) {
  let now = startAt;
  for (let i = 0; i < count; i++) {
    now += 16.7;
    const cb = rafCallback; rafCallback = null;
    assert.ok(cb, "frame loop stopped scheduling");
    cb(now);
  }
  return now;
}

test("page loads, menu builds, Play runs gameplay, dev win returns to lobby", async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const v = html.match(/main\.js\?v=([\d.]+)/)[1];
  await import(`../src/main.js?v=${v}`);
  const { state } = await import(`../src/state.js?v=${v}`);

  // Menu built with all six hero cards; no game running yet.
  assert.equal(el("heroes").children.length, 6);
  assert.equal(state.game, null);
  let now = runFrames(5, performance.now());

  // Play: menu hides, controls show, game starts.
  el("play").click();
  assert.equal(el("menu").style.display, "none");
  assert.equal(el("controls").style.display, "flex");
  assert.ok(state.game, "game did not start");
  // Music element created inside the Play gesture, playing the
  // first level's recorded loop (Rossini), looping at volume 0.7.
  assert.equal(audioInstances.length, 1, "music element not created on Play");
  assert.match(audioInstances[0].src, /rossini-loop\.ogg/);
  assert.equal(audioInstances[0].loop, true);
  assert.equal(audioInstances[0].volume, 0.7);
  assert.equal(audioInstances[0].paused, false);
  const startX = state.game.x;

  // Hold right + fire for ~2 seconds of frames: player advances,
  // bubbles fly, nothing throws.
  for (const fn of windowHandlers.keydown || []) {
    fn({ key: "ArrowRight", preventDefault() {} });
    fn({ key: " ", preventDefault() {} });
  }
  now = runFrames(120, now);
  assert.ok(state.game.x > startX, "player did not move right");
  for (const fn of windowHandlers.keyup || []) {
    fn({ key: "ArrowRight" }); fn({ key: " " });
  }

  // Dev-mode victory: end screen state, controls hidden by update().
  el("devWin").click();
  assert.equal(state.game.won, true);
  assert.equal(audioInstances[0].paused, true, "music must stop on the win screen");
  now = runFrames(10, now);
  assert.equal(el("controls").style.display, "none");

  // Tap canvas: back to lobby, menu rebuilt, settings still opens.
  el("game").fire("pointerdown");
  assert.equal(state.game, null);
  // Inline display cleared, so the stylesheet menu layout applies again.
  assert.equal(el("menu").style.display, "");
  assert.equal(el("heroes").children.length, 6);
  el("settingsBtn").fire("pointerup");
  assert.equal(el("settingsModal").style.display, "grid");
});
