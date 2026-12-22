import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSave, saveSave } from '../src/storage.js?v=1.0.0';
import { state } from '../src/state.js?v=1.0.0';

test('storage: first visit and corrupt data fall back safely', () => {
  const empty = { getItem: () => null, setItem: () => {} };
  const save = loadSave(empty);
  assert.equal(save.progress.unlocked, 0);
  assert.equal(save.settings.sfx, true);
  const corrupt = { getItem: () => '{broken', setItem: () => {} };
  assert.equal(loadSave(corrupt).difficultyId, 'normal');
  let stored = null;
  const mem = { getItem: () => stored, setItem: (k, v) => { stored = v; } };
  state.progress.best = 1234;
  saveSave(state, mem);
  assert.equal(loadSave(mem).progress.best, 1234);
});

test('every DOM id referenced by ui/main exists in index.html', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ids = new Set([...html.matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]));
  for (const file of ['../src/ui.js', '../src/main.js']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\$\('([\w-]+)'\)|getElementById\('([\w-]+)'\)/g)) {
      const id = m[1] || m[2];
      assert.ok(ids.has(id), `${file} references missing #${id}`);
    }
  }
});

test('menu starts on menu screen with sane defaults', () => {
  assert.equal(state.screen, 'menu');
  assert.equal(state.campaign, true);
});
