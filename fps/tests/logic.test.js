import { test } from "node:test";
import assert from "node:assert/strict";
import { HEROES, MISSIONS, DIFFICULTIES, WEAPONS, relationName } from "../src/config.js";
import * as L from "../src/logic.js";

test("content: 6 heroes, 3 missions, weapons, difficulties", () => {
  assert.equal(HEROES.length, 6);
  assert.equal(MISSIONS.length, 3);
  assert.deepEqual(MISSIONS.map(m => m.id), ["ohad", "eitan", "raz"]);
  assert.ok(WEAPONS.length >= 3);
  for (const m of MISSIONS) {
    assert.ok(m.waves.length >= 3 && m.bossHp > 0 && m.music.url.startsWith("https://"));
    assert.ok(m.bossAttacks.length >= 2);
  }
});
test("relation names per family", () => {
  const galKid = HEROES.find(h => h.family === "gal");
  const ohadKid = HEROES.find(h => h.family === "ohad");
  assert.equal(relationName(galKid, MISSIONS[1]), "אבא איתן");
  assert.equal(relationName(ohadKid, MISSIONS[0]), "אבא אוהד");
  assert.equal(relationName(galKid, MISSIONS[2]), "דוד רז");
});
test("damage: shield absorbs first, noLose never dies", () => {
  assert.deepEqual(L.applyDamage(100, 40, 30), { hp: 100, shield: 10, dead: false });
  assert.deepEqual(L.applyDamage(50, 10, 80), { hp: 0, shield: 0, dead: true });
  const r = L.applyDamage(5, 0, 999, true);
  assert.equal(r.hp, 1); assert.equal(r.dead, false);
});
test("scaling and boss phase", () => {
  assert.ok(L.bossHpFor(MISSIONS[2], DIFFICULTIES.legendary) > L.bossHpFor(MISSIONS[2], DIFFICULTIES.small));
  assert.equal(L.bossPhase(60, 100), 1); assert.equal(L.bossPhase(50, 100), 2);
  assert.ok(L.enemyHpFor(3, DIFFICULTIES.small) >= 1);
});
test("waves compose from roster", () => {
  const w = L.waveComposition(MISSIONS[1], 0);
  assert.equal(w.length, MISSIONS[1].waves[0]);
  assert.ok(w.every(k => MISSIONS[1].enemies.includes(k)));
});
test("spawns stay in arena and away from player", () => {
  let seed = 42; const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const p of L.spawnPositions(30, { x: 0, z: 20 }, rng)) {
    assert.ok(Math.abs(p.x) <= 26 && Math.abs(p.z) <= 26);
  }
});
test("AI chases from far, attacks in range", () => {
  const def = { speed: 3, range: 2, ranged: false };
  const far = L.aiStep({ x: 0, z: 0, def, cooldown: 0, age: 0, seed: 1 }, { x: 10, z: 0 }, 0.016, DIFFICULTIES.medium);
  assert.ok(far.vx > 0 && !far.attack);
  const near = L.aiStep({ x: 9, z: 0, def, cooldown: 0, age: 0, seed: 1 }, { x: 10, z: 0 }, 0.016, DIFFICULTIES.medium);
  assert.ok(near.attack);
});
test("collision pushes circle out of boxes and walls", () => {
  const p = L.collideCircle({ x: 0, z: 0 }, 0.5, [{ x: 0, z: 0, hw: 1, hd: 1 }]);
  assert.ok(Math.abs(p.x) >= 1.5 || Math.abs(p.z) >= 1.5);
  const q = L.collideCircle({ x: 99, z: -99 }, 0.5, []);
  assert.ok(q.x <= 25.5 && q.z >= -25.5);
});
test("segment-sphere hit test", () => {
  assert.ok(L.segmentHitsSphere({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 }, { x: 0.2, y: 1, z: -5 }, 0.8));
  assert.ok(!L.segmentHitsSphere({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 }, { x: 3, y: 1, z: -5 }, 0.8));
});
test("scoring, stars, sansa meter", () => {
  assert.equal(L.scoreForKill({ score: 100 }, true), 150);
  assert.equal(L.starsFor(90, 100), 3); assert.equal(L.starsFor(10, 100), 1);
  assert.equal(L.sansaGain(95, 3), 100);
});
