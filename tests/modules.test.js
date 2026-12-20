import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

// Module structure checks: the refactor split the old ~930-line
// main.js into one-responsibility modules. These tests keep it that
// way — files exist, stay small, import graph is acyclic, and every
// module import carries the same cache-bust version as index.html.

const srcDir = new URL("../src/", import.meta.url);
const files = readdirSync(srcDir).filter(f => f.endsWith(".js")).sort();
const source = Object.fromEntries(
  files.map(f => [f, readFileSync(new URL(f, srcDir), "utf8")]));

test("expected modules exist and main.js is only a composition root", () => {
  for (const f of ["config.js", "state.js", "storage.js", "audio.js",
                   "input.js", "ui.js", "engine.js", "render.js", "main.js"])
    assert.ok(files.includes(f), `missing src/${f}`);
  const mainLines = source["main.js"].split("\n").length;
  assert.ok(mainLines <= 80, `main.js grew to ${mainLines} lines; move behavior into a module`);
  for (const f of files) {
    const lines = source[f].split("\n").length;
    assert.ok(lines <= 400, `src/${f} is ${lines} lines; split it by responsibility`);
  }
});

test("import graph is acyclic and every import target exists", () => {
  const graph = {};
  for (const f of files) {
    graph[f] = [...source[f].matchAll(/from "\.\/([\w-]+\.js)(?:\?v=[\d.]+)?"/g)]
      .map(m => m[1]);
    for (const target of graph[f])
      assert.ok(existsSync(new URL(target, srcDir)), `${f} imports missing ${target}`);
  }
  const visiting = new Set(), done = new Set();
  const visit = f => {
    assert.ok(!visiting.has(f), `import cycle through ${f}`);
    if (done.has(f)) return;
    visiting.add(f);
    for (const target of graph[f] || []) visit(target);
    visiting.delete(f);
    done.add(f);
  };
  for (const f of files) visit(f);
});

test("every module import carries the index.html cache-bust version", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const version = html.match(/main\.js\?v=([\d.]+)/)[1];
  for (const f of files) {
    for (const m of source[f].matchAll(/from "(\.\/[\w-]+\.js(?:\?v=[\d.]+)?)"/g))
      assert.equal(m[1].split("?v=")[1], version,
        `${f} imports ${m[1]}; phones could mix stale modules with the new build`);
  }
});

test("state, storage, audio and input load outside the browser", async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const v = html.match(/main\.js\?v=([\d.]+)/)[1];
  const { state, W, H, GROUND } = await import(`../src/state.js?v=${v}`);
  assert.equal(state.selCampaign, true); // menu defaults to full campaign
  assert.equal(state.game, null);
  assert.ok(W > H && GROUND < H);
  const { save, settings } = await import(`../src/storage.js?v=${v}`);
  assert.equal(save.best, 0);
  assert.equal(typeof settings.sound, "boolean");
  const audio = await import(`../src/audio.js?v=${v}`);
  for (const fn of ["sfx", "startMusic", "stopMusic", "unlockAudio"])
    assert.equal(typeof audio[fn], "function", fn);
  const { keys, touch } = await import(`../src/input.js?v=${v}`);
  assert.ok(keys instanceof Set);
  assert.equal(touch.fire, false);
});

test("README is in English and documents architecture and versioning", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.ok(!/[\u0590-\u05FF]/.test(readme),
    "README must stay English; Hebrew belongs in the game UI only");
  for (const heading of ["## How to play", "## Architecture", "### Tests",
                         "### Versioning", "### Publishing"])
    assert.ok(readme.includes(heading), `README missing ${heading}`);
});
