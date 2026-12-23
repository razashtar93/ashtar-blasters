import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { LEVELS } from "../src/config.js";

// Music regression suite (v2.1.0): Raz heard no music with the
// iPhone silent switch on because the old music was synthesized
// WebAudio, which iOS mutes in silent mode. Music now plays
// recorded public-domain loops through an HTMLAudioElement, like
// the FPS version. These tests pin the level->track mapping, the
// files on disk, and the element lifecycle (create once in the
// Play gesture, swap src per campaign level, stop on end screens,
// respect the settings toggle, survive a rejected play()).

const EXPECTED = {
  ohad: "assets/music/rossini-loop.ogg",
  eitan: "assets/music/vivaldi-loop.ogg",
  raz: "assets/music/beethoven5-loop.ogg",
};

test("each level maps to its classical loop and the file exists", () => {
  assert.deepEqual(LEVELS.map(l => l.id), ["ohad", "eitan", "raz"]);
  for (const level of LEVELS) {
    assert.equal(level.music.src, EXPECTED[level.id], level.id);
    assert.match(level.music.title, /public domain/);
    const file = new URL(`../${level.music.src}`, import.meta.url);
    assert.ok(statSync(file).size > 100_000, `${level.music.src} missing or truncated`);
  }
});

test("audio.js plays music via HTMLAudioElement, no synthesized music left", () => {
  const audio = readFileSync(new URL("../src/audio.js", import.meta.url), "utf8");
  assert.match(audio, /new Audio\(\)/);
  assert.match(audio, /musicEl\.loop = true/);
  assert.match(audio, /musicEl\.preload = "auto"/);
  assert.match(audio, /musicEl\.volume = 0\.7/);
  assert.match(audio, /result\.catch\(\(\) => \{\}\)/); // rejected play() stays silent
  assert.match(audio, /settings\.music/); // settings toggle respected
  assert.ok(!audio.includes("startEpicMusic"));
  assert.ok(!audio.includes("const MUSIC"));
  assert.ok(!audio.includes("setInterval"), "no synth music timer");
  // Sound effects stay synthesized WebAudio.
  assert.match(audio, /export function sfx/);
  assert.match(audio, /createOscillator/);
});

test("version is 2.1.0 everywhere in the 2D game; FPS link untouched", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /גרסה 2\.1\.0/);
  assert.match(html, /main\.js\?v=2\.1\.0/);
  assert.match(html, /href="\.\/fps\/\?v=1\.1\.0"/);
  const srcDir = new URL("../src/", import.meta.url);
  for (const f of readdirSync(srcDir).filter(f => f.endsWith(".js"))) {
    const src = readFileSync(new URL(f, srcDir), "utf8");
    assert.ok(!src.includes("?v=2.0.0"), `${f} still cache-busts 2.0.0`);
    for (const m of src.matchAll(/\?v=([\d.]+)/g))
      assert.equal(m[1], "2.1.0", `${f} has ?v=${m[1]}`);
  }
});

test("README credits the public-domain recordings", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const name of ["Rossini", "Vivaldi", "Beethoven", "Musopen",
                      "Wikimedia Commons", "public domain",
                      "rossini-loop.ogg", "vivaldi-loop.ogg", "beethoven5-loop.ogg"])
    assert.ok(readme.includes(name), `README missing ${name}`);
});

// --- behavior, with a fake media element ---
class FakeAudio {
  static instances = [];
  static rejectNext = false;
  constructor() {
    this.paused = true;
    this.currentTime = 5;
    this.playCalls = 0;
    FakeAudio.instances.push(this);
  }
  play() {
    this.playCalls++;
    if (FakeAudio.rejectNext) {
      FakeAudio.rejectNext = false;
      return Promise.reject(new Error("autoplay blocked"));
    }
    this.paused = false;
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}
const docHandlers = {};
globalThis.Audio = FakeAudio;
globalThis.document = {
  hidden: false,
  addEventListener: (type, fn) => { (docHandlers[type] ||= []).push(fn); },
};
const fireVisibility = hidden => {
  globalThis.document.hidden = hidden;
  for (const fn of docHandlers.visibilitychange || []) fn();
};

test("music element lifecycle: start, campaign switch, visibility, stop, toggle", async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const v = html.match(/main\.js\?v=([\d.]+)/)[1];
  // Same ?v= specifier audio.js uses, so this is the settings
  // instance audio.js reads.
  const { settings } = await import(`../src/storage.js?v=${v}`);
  const { startMusic, stopMusic } = await import(`../src/audio.js?v=${v}`);
  settings.music = true;

  // Game start (Play gesture): element created, Ohad/Rossini plays.
  startMusic(LEVELS[0]);
  assert.equal(FakeAudio.instances.length, 1);
  const el = FakeAudio.instances[0];
  assert.equal(el.src, `./assets/music/rossini-loop.ogg?v=${v}`);
  assert.equal(el.loop, true);
  assert.equal(el.preload, "auto");
  assert.equal(el.volume, 0.7);
  assert.equal(el.paused, false);

  // Campaign portal to Eitan: same unlocked element, src swaps.
  startMusic(LEVELS[1]);
  assert.equal(FakeAudio.instances.length, 1, "must reuse the unlocked element");
  assert.equal(el.src, `./assets/music/vivaldi-loop.ogg?v=${v}`);
  assert.equal(el.paused, false);

  // Background tab pauses; returning resumes.
  fireVisibility(true);
  assert.equal(el.paused, true);
  fireVisibility(false);
  assert.equal(el.paused, false);

  // Win/lose/menu stop: paused and rewound, and a later visibility
  // flip must not resurrect it.
  stopMusic();
  assert.equal(el.paused, true);
  assert.equal(el.currentTime, 0);
  fireVisibility(true);
  fireVisibility(false);
  assert.equal(el.paused, true);

  // Settings toggle off: startMusic is a no-op.
  settings.music = false;
  startMusic(LEVELS[2]);
  assert.equal(el.src, `./assets/music/vivaldi-loop.ogg?v=${v}`);
  assert.equal(el.paused, true);
  settings.music = true;

  // A rejected play() (autoplay policy) is swallowed, track still set.
  FakeAudio.rejectNext = true;
  startMusic(LEVELS[2]);
  assert.equal(el.src, `./assets/music/beethoven5-loop.ogg?v=${v}`);
  await new Promise(resolve => setImmediate(resolve)); // unhandled rejection would fail here

  // Defensive: no level / no track never throws.
  startMusic(null);
  startMusic({});
  stopMusic();
});
