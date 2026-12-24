import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSim, stepSim, jumpToPhase, continueFreeFlight, damagePlayer,
  currentMission, objectiveTarget, lockedEnemy, forwardOf,
} from '../src/sim.js?v=1.1.0';
import { PLAYER, WORLD, terrainHeight, biomeAt, LOD, lodLevel } from '../src/config.js?v=1.1.0';

const idle = { steerX: 0, steerY: 0, fire: false, boost: false, brake: false, missile: false };
function run(sim, input, seconds) {
  const steps = Math.round(seconds / (1 / 60));
  for (let i = 0; i < steps; i++) stepSim(sim, input, 1 / 60);
}

test('flight: ship moves forward, steering turns, boost speeds up', () => {
  const sim = createSim();
  const start = { ...sim.player };
  run(sim, idle, 1);
  assert.ok(sim.player.z < start.z - 40, 'cruise flight moves toward -Z');
  const yaw0 = sim.player.yaw;
  run(sim, { ...idle, steerX: 1 }, 0.5);
  assert.notEqual(sim.player.yaw, yaw0, 'joystick X yaws the ship');
  const pitch0 = sim.player.pitch;
  run(sim, { ...idle, steerY: 1 }, 0.5);
  assert.ok(sim.player.pitch > pitch0, 'pushing up climbs');
  run(sim, { ...idle, boost: true }, 2);
  assert.ok(sim.player.speed > PLAYER.cruiseSpeed + 30, 'boost raises speed');
  assert.ok(sim.player.speed <= PLAYER.boostSpeed + 1);
});

test('pitch is clamped so the ship cannot loop forever', () => {
  const sim = createSim();
  run(sim, { ...idle, steerY: 1 }, 4);
  assert.ok(sim.player.pitch <= PLAYER.maxPitch + 0.001);
});

test('lasers fire, travel and damage a locked drone', () => {
  const sim = createSim();
  const drone = sim.enemies[0];
  // Park the ship facing the drone, in lock range.
  sim.player.x = drone.x; sim.player.y = drone.y; sim.player.z = drone.z + 160;
  sim.player.yaw = 0; sim.player.pitch = 0;
  stepSim(sim, idle, 1 / 60);
  assert.equal(lockedEnemy(sim)?.id, drone.id, 'drone ahead is locked');
  const hp0 = drone.hp;
  run(sim, { ...idle, fire: true }, 1.2);
  assert.ok(drone.hp < hp0 || !drone.alive, 'lasers damage the drone');
});

test('missile needs a lock, then homes and hits hard', () => {
  const sim = createSim();
  sim.player.x = 0; sim.player.y = 700; sim.player.z = 850; sim.player.yaw = Math.PI; // far away, facing out
  stepSim(sim, { ...idle, missile: true }, 1 / 60);
  assert.equal(sim.missiles.length, 0, 'no lock, no missile');
  assert.ok(sim.events.some((e) => e.type === 'noLock'));
  const drone = sim.enemies[0];
  sim.player.x = drone.x; sim.player.y = drone.y; sim.player.z = drone.z + 200;
  sim.player.yaw = 0; sim.player.pitch = 0;
  stepSim(sim, idle, 1 / 60);
  stepSim(sim, { ...idle, missile: true }, 1 / 60);
  assert.equal(sim.missiles.length, 1);
  run(sim, idle, 3);
  assert.equal(drone.alive, false, 'missile killed the drone');
  assert.ok(sim.score > 0 && sim.kills >= 1);
});

test('shield absorbs first, regenerates after a quiet spell, hull death ends game', () => {
  const sim = createSim();
  sim.enemies = []; sim.asteroids = [];
  damagePlayer(sim, 30);
  assert.equal(sim.player.shield, PLAYER.shield - 30);
  assert.equal(sim.player.hull, PLAYER.hull);
  run(sim, idle, PLAYER.shieldRegenDelay + 2);
  assert.ok(sim.player.shield > PLAYER.shield - 30, 'shield regenerates');
  damagePlayer(sim, 500);
  assert.equal(sim.over, 'defeat');
});

test('mission chain: drones -> descend gate -> planet -> ascend -> boss -> victory', () => {
  const sim = createSim();
  assert.equal(currentMission(sim).id, 'drones');
  for (const e of [...sim.enemies]) {
    e.hp = 1;
    // Kill via a point-blank laser burst facing each drone.
    sim.player.x = e.x; sim.player.y = e.y; sim.player.z = e.z + 90;
    sim.player.yaw = 0; sim.player.pitch = 0;
    run(sim, { ...idle, fire: true }, 0.8);
  }
  assert.equal(currentMission(sim).id, 'descend');
  // Fly into the descent gate.
  sim.player.x = WORLD.descentGate.x; sim.player.y = WORLD.descentGate.y;
  sim.player.z = WORLD.descentGate.z + 30; sim.player.yaw = 0; sim.player.pitch = 0;
  run(sim, idle, 1);
  assert.equal(sim.zone, 'planet');
  assert.equal(currentMission(sim).id, 'planet');
  assert.ok(sim.enemies.some((e) => e.kind === 'turret'));
  assert.ok(sim.enemies.some((e) => e.kind === 'fighter'));
  for (const e of [...sim.enemies]) e.alive = false;
  // Force the completion check through a real kill path:
  const turret = sim.enemies[0];
  turret.alive = true; turret.hp = 1;
  sim.player.x = turret.x; sim.player.y = turret.y + 6; sim.player.z = turret.z + 110;
  sim.player.yaw = 0; sim.player.pitch = 0;
  run(sim, { ...idle, fire: true }, 1);
  assert.equal(currentMission(sim).id, 'ascend');
  sim.player.x = WORLD.ascentGate.x; sim.player.y = WORLD.ascentGate.y;
  sim.player.z = WORLD.ascentGate.z + 30; sim.player.yaw = 0; sim.player.pitch = 0;
  run(sim, idle, 1);
  assert.equal(sim.zone, 'space');
  assert.equal(currentMission(sim).id, 'boss');
  const boss = sim.enemies.find((e) => e.kind === 'boss');
  assert.ok(boss && boss.alive);
  boss.hp = 1;
  sim.player.x = boss.x; sim.player.y = boss.y; sim.player.z = boss.z + 220;
  sim.player.yaw = 0; sim.player.pitch = 0; // boss ahead toward -Z
  run(sim, { ...idle, fire: true }, 1.5);
  assert.equal(sim.over, 'victory');
});

test('planet flight: terrain collision hurts and pushes the ship up', () => {
  const sim = createSim();
  jumpToPhase(sim, 2);
  assert.equal(sim.zone, 'planet');
  sim.player.x = 240; sim.player.z = -420;
  sim.player.y = terrainHeight(240, -420) + 2;
  sim.player.pitch = -0.6;
  const hull0 = sim.player.hull, shield0 = sim.player.shield;
  run(sim, idle, 0.4);
  assert.ok(sim.player.y >= Math.max(terrainHeight(sim.player.x, sim.player.z), 0) + 6);
  assert.ok(sim.player.hull < hull0 || sim.player.shield < shield0, 'ground scrape damages');
});

test('asteroid collision damages and deflects', () => {
  const sim = createSim();
  const rock = sim.asteroids[0];
  sim.player.x = rock.x; sim.player.y = rock.y; sim.player.z = rock.z + rock.r + 2;
  sim.player.yaw = 0; sim.player.pitch = 0;
  const shield0 = sim.player.shield;
  run(sim, idle, 0.3);
  assert.ok(sim.player.shield < shield0 || sim.player.hull < PLAYER.hull);
});

test('enemies shoot back and bolts can hit the player', () => {
  const sim = createSim();
  const drone = sim.enemies[0];
  sim.player.x = drone.x; sim.player.y = drone.y; sim.player.z = drone.z + 150;
  sim.player.yaw = 0; sim.player.pitch = 0;
  let sawBolt = false;
  for (let i = 0; i < 60 * 6; i++) {
    stepSim(sim, idle, 1 / 60);
    if (sim.bolts.length) sawBolt = true;
    // Keep station so the drone stays in range.
    sim.player.x = drone.x; sim.player.y = drone.y; sim.player.z = drone.z + 150;
  }
  assert.ok(sawBolt, 'drone fired bolts');
});

test('objective target points at gate during descend, enemy otherwise', () => {
  const sim = createSim();
  assert.ok(objectiveTarget(sim).enemyId, 'drones phase targets an enemy');
  jumpToPhase(sim, 1);
  assert.equal(objectiveTarget(sim).label, 'Descent gate');
  jumpToPhase(sim, 4);
  assert.equal(currentMission(sim).id, 'boss');
});

test('free flight after victory clears objectives and restores the ship', () => {
  const sim = createSim();
  sim.over = 'victory';
  sim.player.hull = 12;
  continueFreeFlight(sim);
  assert.equal(sim.over, null);
  assert.equal(sim.freeFlight, true);
  assert.ok(sim.player.hull >= 60);
});

test('terrain has ocean, beaches, forest, desert and snowy peaks', () => {
  const seen = new Set();
  let min = Infinity, max = -Infinity;
  for (let x = -1300; x <= 1300; x += 65) {
    for (let z = -1300; z <= 1300; z += 65) {
      const h = terrainHeight(x, z);
      min = Math.min(min, h); max = Math.max(max, h);
      seen.add(biomeAt(x, z, h).name);
    }
  }
  assert.ok(min < 0, 'ocean floor below water');
  assert.ok(max > 80, 'mountains rise high');
  for (const biome of ['ocean-floor', 'beach', 'forest', 'desert', 'snow']) {
    assert.ok(seen.has(biome), `biome present: ${biome}`);
  }
});

test('forwardOf matches yaw/pitch conventions', () => {
  const f = forwardOf(0, 0);
  assert.ok(Math.abs(f.x) < 1e-9 && f.y === 0 && f.z === -1);
  assert.ok(forwardOf(0, 0.5).y > 0, 'positive pitch climbs');
  assert.ok(forwardOf(Math.PI / 2, 0).x < 0, 'positive yaw turns left');
});

test('LOD bands: full detail near, impostor mid, culled far', () => {
  assert.equal(lodLevel(0, LOD.treeNear, LOD.treeFar), 0);
  assert.equal(lodLevel(LOD.treeNear, LOD.treeNear, LOD.treeFar), 0);
  assert.equal(lodLevel(LOD.treeNear + 1, LOD.treeNear, LOD.treeFar), 1);
  assert.equal(lodLevel(LOD.treeFar, LOD.treeNear, LOD.treeFar), 1);
  assert.equal(lodLevel(LOD.treeFar + 1, LOD.treeNear, LOD.treeFar), 2);
  for (const [near, far] of [[LOD.asteroidNear, LOD.asteroidFar], [LOD.propNear, LOD.propFar]]) {
    assert.ok(near > 0 && far > near, 'bands are ordered');
    assert.equal(lodLevel(near - 1, near, far), 0);
    assert.equal(lodLevel(far + 1, near, far), 2);
  }
});
