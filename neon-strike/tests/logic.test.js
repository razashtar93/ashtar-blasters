import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, WEAPONS, ENEMIES, TOUCH_LAYOUT } from '../src/config.js';
import * as L from '../src/logic.js';

test('content: 3 distinct missions, 3 weapons, 5 enemy types', () => {
  assert.equal(MISSIONS.length, 3);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, 3);
  assert.equal(WEAPONS.length, 3);
  assert.deepEqual(Object.keys(ENEMIES).sort(),
    ['rusher', 'scout', 'sentinel', 'titan', 'turret']);
  const types = new Set(MISSIONS.flatMap((m) => m.objectives.map((o) => o.type)));
  assert.deepEqual([...types].sort(), ['activate', 'boss', 'clear', 'collect']);
  for (const m of MISSIONS) assert.ok(m.objectives.length >= 3, m.id);
});

test('damage: headshot and overcharge multiply', () => {
  const w = WEAPONS[0];
  assert.equal(L.shotDamage(w), w.damage);
  assert.equal(L.shotDamage(w, { headshot: true }), w.damage * 2);
  assert.equal(L.shotDamage(w, { headshot: true, overcharge: true }), w.damage * 4);
});

test('difficulty scaling and score', () => {
  const easy = L.difficultyById('easy');
  const legend = L.difficultyById('legend');
  assert.ok(L.enemyHp('sentinel', legend) > L.enemyHp('sentinel', easy));
  assert.ok(L.killScore('scout', legend, true) > L.killScore('scout', easy));
  assert.equal(L.difficultyById('nope').id, 'normal');
});

test('objective completion rules', () => {
  assert.equal(L.objectiveDone({ type: 'clear' }, { alive: 0, spawned: 3 }), true);
  assert.equal(L.objectiveDone({ type: 'clear' }, { alive: 0, spawned: 0 }), false);
  assert.equal(L.objectiveDone({ type: 'clear' }, { alive: 1, spawned: 3 }), false);
  assert.equal(L.objectiveDone({ type: 'activate', channel: 3 }, { channel: 3 }), true);
  assert.equal(L.objectiveDone({ type: 'collect', count: 4 }, { collected: 3 }), false);
  assert.equal(L.objectiveDone({ type: 'boss' }, { bossDead: true }), true);
});

test('channel advances in radius and decays outside', () => {
  assert.equal(L.channelStep(1, true, 0.5, 3), 1.5);
  assert.ok(L.channelStep(1, false, 1, 3) < 1);
  assert.equal(L.channelStep(2.9, true, 1, 3), 3);
});

test('boss phases, stars, emp, campaign flow', () => {
  assert.equal(L.bossPhase(0.9), 1);
  assert.equal(L.bossPhase(0.5), 2);
  assert.equal(L.bossPhase(0.2), 3);
  assert.equal(L.starsFor(0.9), 3);
  assert.equal(L.starsFor(0.4), 2);
  assert.equal(L.starsFor(0.1), 1);
  assert.equal(L.empFraction(10, 5, 10), 0.5);
  assert.equal(L.empFraction(10, 12, 10), 1);
  assert.equal(L.nextMission(0, 3), 1);
  assert.equal(L.nextMission(2, 3), -1);
});

test('collision: circle pushed out of boxes and clamped to arena', () => {
  const boxes = [{ x: 0, z: 0, hw: 2, hd: 1, h: 2 }];
  const [x, z] = L.collideBoxes(0.5, 0, 0.45, boxes);
  assert.ok(Math.abs(z) >= 1.45 - 1e-9 || Math.abs(x) >= 2.45 - 1e-9);
  const [cx, cz] = L.collideBoxes(10, 10, 0.45, boxes);
  assert.deepEqual([cx, cz], [10, 10]);
  assert.deepEqual(L.clampToArena(99, -99, [40, 30], 0.5), [19.5, -14.5]);
});

test('touch buttons never overlap (grid separation)', () => {
  // Rectangles in right/bottom space for the right-hand cluster.
  const rects = ['fire', 'jump', 'reload', 'weapon', 'emp'].map((k) => {
    const b = TOUCH_LAYOUT[k];
    return { k, x1: b.right, x2: b.right + b.size, y1: b.bottom, y2: b.bottom + b.size };
  });
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const overlap = a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
      assert.equal(overlap, false, `${a.k} overlaps ${b.k}`);
    }
  }
  // Stick (left) vs fire cluster (right) cannot meet on a 390px-wide phone:
  // stick ends at 18+124=142 from left; widest right button starts at
  // 390-(122+56)=212 from left.
  assert.ok(TOUCH_LAYOUT.stick.left + TOUCH_LAYOUT.stick.size <
    390 - (TOUCH_LAYOUT.reload.right + TOUCH_LAYOUT.reload.size));
});
