import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODULES = ["config", "logic", "state", "storage", "audio", "input", "world", "engine", "ui", "main"];
const src = Object.fromEntries(MODULES.map(m => [m, readFileSync(join(root, "src", `${m}.js`), "utf8")]));
const html = readFileSync(join(root, "index.html"), "utf8");

test("all modules exist, main stays a small composition root", () => {
  for (const m of MODULES) assert.ok(existsSync(join(root, "src", `${m}.js`)), m);
  assert.ok(src.main.split("\n").length < 110, "main.js too big");
  for (const m of MODULES) assert.ok(src[m].split("\n").length < 520, `${m}.js too big`);
});
test("import graph is acyclic and targets exist", () => {
  const graph = {};
  for (const m of MODULES) {
    graph[m] = [...src[m].matchAll(/from "\.\/(\w+)\.js/g)].map(x => x[1]);
    for (const t of graph[m]) assert.ok(MODULES.includes(t), `${m} -> ${t}`);
  }
  const seen = new Set(), stack = new Set();
  const visit = n => {
    assert.ok(!stack.has(n), `cycle at ${n}`);
    if (seen.has(n)) return;
    stack.add(n); graph[n].forEach(visit); stack.delete(n); seen.add(n);
  };
  MODULES.forEach(visit);
  assert.deepEqual(graph.logic, ["config"]);
  assert.ok(!graph.ui.includes("engine"), "ui must not import engine");
  assert.ok(!graph.world.includes("engine"), "world must not import engine");
});
test("version consistent: config, html cache-bust, every import", () => {
  const v = src.config.match(/VERSION = "([\d.]+)"/)[1];
  assert.ok(html.includes(`main.js?v=${v}`));
  for (const m of MODULES)
    for (const imp of src[m].matchAll(/from "\.\/\w+\.js\?v=([\d.]+)"/g))
      assert.equal(imp[1], v, `${m} import version`);
});
test("Hebrew UI, English dev docs", () => {
  assert.ok(html.includes('lang="he"') && html.includes("שחקו"));
  const design = readFileSync(join(root, "DESIGN.md"), "utf8");
  assert.ok(design.includes("Architecture") && design.includes("public domain"));
});
test("touch + desktop controls present in page", () => {
  for (const id of ["stick", "fire", "jump", "reload", "weapon", "sansaBtn", "pauseBtn", "crosshair", "bossBar"])
    assert.ok(html.includes(`id="${id}"`), id);
});
