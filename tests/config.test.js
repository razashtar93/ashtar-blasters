import test from "node:test";
import assert from "node:assert/strict";
import { HEROES, LEVELS, DIFFICULTIES, bossHpFor } from "../src/config.js";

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
    assert.match(level.music.src, /^assets\/music\/[a-z0-9-]+\.ogg$/);
    assert.match(level.music.title, /public domain/);
    assert.ok(level.bossHp > 0);
  }
  assert.ok(DIFFICULTIES.small.lives > DIFFICULTIES.big.lives);
});

test("boss HP scales down for little kids so fights stay finishable", () => {
  for (const level of LEVELS) {
    assert.ok(bossHpFor(level, DIFFICULTIES.small) < bossHpFor(level, DIFFICULTIES.medium));
    assert.ok(bossHpFor(level, DIFFICULTIES.medium) < bossHpFor(level, DIFFICULTIES.big));
    assert.equal(bossHpFor(level, DIFFICULTIES.big), level.bossHp);
  }
  // Slowest hero (Ori, 0.4s per bubble) vs final boss on "small":
  // perfect-hit time-to-kill must stay under ~35 seconds.
  const ori = HEROES.find(h => h.id === "ori");
  const ttk = bossHpFor(LEVELS[2], DIFFICULTIES.small) * ori.fireRate;
  assert.ok(ttk <= 35, `small final-boss TTK ${ttk}s is a grind for a 3-4 year old`);
});

test("boss names follow family relations per hero", async () => {
  const { relationName } = await import("../src/config.js");
  const lihan = HEROES.find(h => h.id === "lihan");
  const romi = HEROES.find(h => h.id === "romi");
  assert.equal(relationName(lihan, LEVELS[1]), "אבא איתן");
  assert.equal(relationName(lihan, LEVELS[0]), "דוד אוהד");
  assert.equal(relationName(romi, LEVELS[0]), "אבא אוהד");
  assert.equal(relationName(romi, LEVELS[1]), "דוד איתן");
  assert.equal(relationName(romi, LEVELS[2]), "דוד רז");
});
