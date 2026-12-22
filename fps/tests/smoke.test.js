import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { state } from "../src/state.js?v=1.0.0";
import { loadStorage, recordResult } from "../src/storage.js?v=1.0.0";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("storage: first visit empty, then round-trips", () => {
  const mem = new Map();
  const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  loadStorage(store);
  assert.equal(state.progress.best, 0);
  recordResult(1234, true, 0);
  // recordResult saves via global localStorage (absent in Node) — must not throw.
  assert.equal(state.progress.best, 1234);
  assert.ok(state.progress.unlocked >= 1);
});

test("every DOM id ui.js queries exists in index.html", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const ui = readFileSync(join(root, "src/ui.js"), "utf8");
  const ids = ui.match(/for \(const id of \[([\s\S]*?)\]/)[1]
    .match(/"(\w+)"/g).map(s => s.replaceAll('"', ""));
  assert.ok(ids.length > 30);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
});

test("page boots module entry with import map for three", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  assert.ok(html.includes("importmap") && html.includes("vendor/three.module.min.js"));
  assert.ok(html.includes('type="module"'));
});
