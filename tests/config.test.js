import test from "node:test";
import assert from "node:assert/strict";
import { HEROES, LEVELS, DIFFICULTIES } from "../src/config.js";

test("six heroes with unique ids and abilities", () => {
  assert.equal(HEROES.length, 6);
  assert.equal(new Set(HEROES.map(h => h.id)).size, 6);
  for (const hero of HEROES) assert.ok(hero.ability && hero.fireRate > 0);
});

test("boss order is Ohad, Eitan, Raz last", () => {
  assert.deepEqual(LEVELS.map(l => l.bossName), ["אוהד", "איתן", "רז"]);
});

test("every level has enemies, music and a boss", () => {
  for (const level of LEVELS) {
    assert.ok(level.enemies.length > 0);
    assert.ok(level.music.length >= 4);
    assert.ok(level.bossHp > 0);
  }
  assert.ok(DIFFICULTIES.small.lives > DIFFICULTIES.big.lives);
});
