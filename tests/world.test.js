import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LEVELS, WORLD, buildLevelLayout, DIFFICULTIES, MODES, modeScaleFor } from "../src/config.js";

// The engine is split into modules under src/; source-level checks
// run against all of them concatenated.
const js = readdirSync(new URL("../src/", import.meta.url))
  .filter(f => f.endsWith(".js")).sort()
  .map(f => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"))
  .join("\n");

test("world is a long scrolling level with a boss arena at the end", () => {
  assert.ok(WORLD.width > 960 * 3);
  assert.ok(WORLD.bossArenaX < WORLD.width - 500);
  assert.ok(WORLD.aggroRange > 200 && WORLD.aggroRange < 700);
});

test("every level layout has platforms and enemies spread along the way", () => {
  for (const level of LEVELS) {
    const { platforms, enemies, arenaX } = buildLevelLayout(level);
    assert.ok(platforms.length >= 6);
    assert.ok(enemies.length >= 10);
    for (const e of enemies) {
      assert.ok(e.x > 400 && e.x < arenaX + 200, `enemy at ${e.x}`);
      assert.ok(level.enemies.includes(e.kind));
    }
    const xs = enemies.map(e => e.x);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1500, "enemies spread out");
  }
});

test("camera follows player and locks in boss arena", () => {
  assert.match(js, /camX/);
  assert.match(js, /bossSpawned\s*\n?\s*\? state\.game\.worldWidth - W/);
  assert.match(js, /state\.game\.x >= state\.game\.arenaX/);
});

test("enemies idle at home and aggro only when player is close", () => {
  assert.match(js, /dist < WORLD\.aggroRange/);
  assert.match(js, /e\.homeX \+ Math\.sin/); // idle patrol/dance at home
  assert.match(js, /if \(e\.aggro\)/);
});

test("platform landing and parallax are implemented", () => {
  assert.match(js, /prevY <= pf\.y/);
  assert.match(js, /camX \* 0\.3/);
  assert.match(js, /camX \* 0\.6/);
});

test("pickups are placed along the level with known kinds", async () => {
  const { PICKUPS } = await import("../src/config.js");
  for (const level of LEVELS) {
    const { pickups } = buildLevelLayout(level);
    assert.ok(pickups.length >= 6);
    assert.ok(pickups.some(p => p.kind === "heart"));
    assert.ok(pickups.some(p => PICKUPS[p.kind].seconds > 0));
    for (const p of pickups) assert.ok(PICKUPS[p.kind], p.kind);
  }
  assert.match(js, /powerUntil/);
  assert.match(js, /pk\.taken = true/);
});

test("each boss has a unique attack and themed props", () => {
  assert.match(js, /kind: "wave"/); // Ohad power chord
  assert.match(js, /kind: "note"/); // Ohad falling notes
  assert.match(js, /boss\.charge/); // Eitan motorcycle charge
  assert.match(js, /reverseUntil/); // Raz changes the rules
  assert.match(js, /props = level\.id === "ohad"/);
  assert.match(js, /level\.id === "eitan"/);
});

test("bosses are tanky and background props sit high, not like pickups", () => {
  assert.ok(LEVELS[0].bossHp >= 90);
  assert.ok(LEVELS[2].bossHp > LEVELS[1].bossHp && LEVELS[1].bossHp > LEVELS[0].bossHp);
  assert.match(js, /252 \+ \(i % 2\) \* 36/);
});

test("on small the boss cannot take hearts, and Sansa reaches ground enemies", () => {
  assert.equal(DIFFICULTIES.small.bossDamage, 0);
  assert.match(js, /source === "boss" \? state\.game\.diff\.bossDamage : 1/);
  assert.match(js, /hurtPlayer\("boss"\)/);
  // Sansa swoops at y=400+-30; ground enemies sit at y=470, inside her
  // 120px reach. At her old y=300 she flew over almost everyone.
  assert.match(js, /state\.game\.sansa\.y = 400 \+ Math\.sin/);
  // The reverse-controls message must not claim controls flipped on small.
  assert.match(js, /רז ניסה לשנות את החוקים/);
});

test("harder difficulties are longer with many more enemies, plus legendary", () => {
  const counts = Object.values(DIFFICULTIES).map(d => buildLevelLayout(LEVELS[0], d, "short"));
  for (let i = 1; i < counts.length; i++) {
    assert.ok(counts[i].enemies.length > counts[i - 1].enemies.length);
    assert.ok(counts[i].width > counts[i - 1].width);
  }
  assert.ok(DIFFICULTIES.legendary.bossHpScale > 1);
});

test("regular mode is about 3x short, small kids always short", () => {
  const short = buildLevelLayout(LEVELS[0], DIFFICULTIES.big, "short");
  const regular = buildLevelLayout(LEVELS[0], DIFFICULTIES.big, "regular");
  assert.ok(regular.width >= short.width * 2.8);
  assert.equal(modeScaleFor("small", "regular"), 1);
  assert.equal(MODES.regular.lengthScale, 3);
});

test("buzz rangers dive at the player and portal leads to next level", () => {
  assert.match(js, /Dive straight at the player/);
  assert.match(js, /game\.portal/);
  assert.match(js, /selLevel = LEVELS\[idx \+ 1\]/);
  assert.match(js, /bossHitCd/);
});

test("Eitan jumps on the motorcycle and crouching dodges him", () => {
  assert.match(js, /wheelies\/jumps/);
  assert.match(js, /game\.crouch \? 58 : 104/);
  assert.match(js, /🏍️/);
});

test("final boss ends the game directly, no portal", () => {
  assert.match(js, /isFinalBoss/);
  assert.match(js, /ניצחתם במשחק/);
});
