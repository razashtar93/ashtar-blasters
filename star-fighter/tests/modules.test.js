import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SRC = ['config', 'sim', 'state', 'storage', 'audio', 'input', 'gfx', 'world', 'ui', 'main'];

test('module layout: split by concern, small composition root', () => {
  for (const name of SRC) {
    assert.ok(existsSync(new URL(`../src/${name}.js`, import.meta.url)), `src/${name}.js exists`);
  }
  const mainLines = read('../src/main.js').split('\n').length;
  assert.ok(mainLines < 230, `main.js stays a composition root (${mainLines} lines)`);
});

test('imports are acyclic and sim stays pure (no DOM / three)', () => {
  const graph = new Map();
  for (const name of SRC) {
    const src = read(`../src/${name}.js`);
    const deps = [...src.matchAll(/from '\.\/([\w-]+)\.js/g)].map((m) => m[1]);
    graph.set(name, deps);
  }
  const visiting = new Set(), done = new Set();
  const visit = (node, path) => {
    assert.ok(!visiting.has(node), `import cycle: ${[...path, node].join(' -> ')}`);
    if (done.has(node)) return;
    visiting.add(node);
    for (const dep of graph.get(node) || []) visit(dep, [...path, node]);
    visiting.delete(node);
    done.add(node);
  };
  for (const name of SRC) visit(name, []);
  const sim = read('../src/sim.js');
  assert.ok(!sim.includes('document') && !sim.includes('window'), 'sim has no DOM');
  assert.ok(!sim.includes("from 'three'"), 'sim has no three.js');
  assert.ok(!read('../src/ui.js').includes("from './world"), 'ui does not import world');
});

test('version is consistent: label, cache-busts, config', () => {
  const html = read('../index.html');
  const label = html.match(/Version ([\d.]+)/)?.[1];
  assert.ok(label, 'version label on the menu');
  const config = read('../src/config.js');
  assert.ok(config.includes(`VERSION = '${label}'`), 'config VERSION matches label');
  const busts = [...html.matchAll(/\?v=([\d.]+)/g)].map((m) => m[1]);
  assert.ok(busts.length >= 2 && busts.every((v) => v === label),
    'every cache-bust in index.html matches the label');
  for (const name of SRC) {
    const src = read(`../src/${name}.js`);
    for (const m of src.matchAll(/from '\.\/[\w-]+\.js\?v=([\d.]+)'/g)) {
      assert.equal(m[1], label, `${name}.js import cache-bust matches`);
    }
  }
});

test('player-facing text is English; no Hebrew UI strings', () => {
  const html = read('../index.html');
  assert.ok(html.includes('<html lang="en" dir="ltr">'));
  assert.ok(!/[֐-׿]/.test(html), 'index.html has no Hebrew text');
  for (const name of SRC) {
    assert.ok(!/[֐-׿]/.test(read(`../src/${name}.js`)), `${name}.js has no Hebrew text`);
  }
});

test('phone layout invariants are in the CSS', () => {
  const html = read('../index.html');
  assert.ok(html.includes('viewport-fit=cover'));
  for (const inset of ['safe-area-inset-top', 'safe-area-inset-bottom',
    'safe-area-inset-left', 'safe-area-inset-right']) {
    assert.ok(html.includes(inset), `${inset} used`);
  }
  // Every fixed control/HUD anchor adds its safe-area inset.
  for (const anchor of ['#fireBtn', '#missileBtn', '#boostBtn', '#pauseBtn', '#statusBox']) {
    const block = html.slice(html.indexOf(anchor), html.indexOf(anchor) + 420);
    assert.ok(block.includes('var(--sa'), `${anchor} is safe-area offset`);
  }
  assert.ok(html.includes('body.playing'), 'zoom/selection lock is scoped to gameplay');
});

test('graphics upgrade invariants: LOD, baked light, post, quality tiers', () => {
  const world = read('../src/world.js');
  const gfx = read('../src/gfx.js');
  // LOD: near detail, far impostors, culled props, distance bands from config.
  assert.ok(world.includes('updateAsteroidLod') && world.includes('updatePlanetLod'));
  assert.ok(world.includes('impostorMesh'), 'far trees use impostors');
  assert.ok(world.includes('lodLevel('), 'LOD bands come from the pure helper');
  // Baked / precomputed lighting: vertex AO + environment probes.
  assert.ok(gfx.includes('bakeVerticalAO'), 'baked vertex AO exists');
  assert.ok(world.includes('PMREMGenerator'), 'environment probes are prefiltered');
  assert.ok(world.includes('baked AO') || world.includes('Baked AO'), 'terrain AO is baked');
  // Mipmapped procedural textures, shader water/sky, bloom post pass.
  assert.ok(gfx.includes('tileFbm'), 'procedural tileable textures');
  assert.ok(gfx.includes('waterMaterial') && gfx.includes('skyMaterial'));
  assert.ok(gfx.includes('createPostFX'), 'bloom post pass exists');
  // Quality tiers actually switch effects: Low disables post + shadows.
  assert.ok(world.includes("postEnabled = q !== 'low'"), 'Low disables post');
  assert.ok(world.includes("castShadow = quality !== 'low'"), 'Low disables shadows');
  // No external assets: everything procedural or already vendored.
  assert.ok(!gfx.includes('http://') && !gfx.includes('https://'), 'gfx loads nothing external');
});
