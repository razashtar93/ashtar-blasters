import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { VERSION } from '../src/config.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const MODULES = ['config', 'logic', 'state', 'storage', 'audio', 'input',
  'world', 'engine', 'ui', 'main'];

test('all modules exist, main stays a small composition root', () => {
  for (const m of MODULES) assert.ok(existsSync(new URL(`src/${m}.js`, root)), m);
  const mainLines = read('src/main.js').split('\n').length;
  assert.ok(mainLines <= 170, `main.js ${mainLines} lines`);
  for (const m of MODULES) {
    const lines = read(`src/${m}.js`).split('\n').length;
    assert.ok(lines <= 850, `${m}.js ${lines} lines`);
  }
});

test('import graph is acyclic and every import carries the version', () => {
  const graph = {};
  for (const m of MODULES) {
    const src = read(`src/${m}.js`);
    graph[m] = [];
    for (const match of src.matchAll(/from '\.\/(\w+)\.js\?v=([\d.]+)'/g)) {
      assert.equal(match[2], VERSION, `${m} imports ${match[1]} at wrong version`);
      graph[m].push(match[1]);
    }
    // No unversioned relative imports.
    assert.equal(/from '\.\/\w+\.js'/.test(src), false, `${m} unversioned import`);
  }
  const visiting = new Set(), done = new Set();
  const visit = (node) => {
    assert.ok(!visiting.has(node), `cycle at ${node}`);
    if (done.has(node)) return;
    visiting.add(node);
    for (const next of graph[node] || []) visit(next);
    visiting.delete(node); done.add(node);
  };
  MODULES.forEach(visit);
});

test('index.html: version label source, cache-bust, safe-area CSS', () => {
  const html = read('index.html');
  assert.ok(html.includes(`main.js?v=${VERSION}`));
  assert.ok(html.includes('viewport-fit=cover'));
  for (const inset of ['safe-area-inset-top', 'safe-area-inset-bottom',
    'safe-area-inset-left', 'safe-area-inset-right']) {
    assert.ok(html.includes(inset), inset);
  }
  // Every touch button and HUD box offset uses a safe-area variable.
  for (const id of ['fireBtn', 'jumpBtn', 'reloadBtn', 'weaponBtn', 'empBtn',
    'pauseBtn', 'stick', 'hpBox', 'ammoBox', 'objectiveBox', 'version']) {
    const rule = html.match(new RegExp(`#${id}\\s*\\{[^}]*\\}`))?.[0] || '';
    assert.ok(rule.includes('var(--s'), `#${id} lacks safe-area offset: ${rule}`);
  }
  assert.ok(html.includes('dir="rtl"'));
});

test('README and DESIGN are English with required sections', () => {
  const readme = read('README.md');
  for (const s of ['How to run', 'Controls', 'Architecture', 'Tests', 'Version']) {
    assert.ok(readme.includes(s), s);
  }
  assert.ok(readme.includes('git clone'));
  assert.ok(read('DESIGN.md').includes('Architecture'));
});

test('three.js is vendored locally, no CDN scripts', () => {
  assert.ok(existsSync(new URL('vendor/three.module.min.js', root)));
  const html = read('index.html');
  assert.equal(/src="https?:/.test(html), false);
  assert.ok(html.includes('./vendor/three.module.min.js'));
});
