// Pure simulation: flight, weapons, enemies, missions, zone transitions.
// No DOM, no Three.js — unit-testable in Node. The renderer only reads this.
import { PLAYER, ENEMIES, MISSIONS, WORLD, terrainHeight, asteroidField } from './config.js?v=1.1.0';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function forwardOf(yaw, pitch) {
  return {
    x: -Math.sin(yaw) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * Math.cos(pitch),
  };
}

let nextId = 1;
function spawnEnemy(sim, kind, x, y, z) {
  const def = ENEMIES[kind];
  const e = {
    id: nextId++, kind, x, y, z, vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0, hp: def.hp, maxHp: def.hp, radius: def.radius,
    fireCd: 1 + Math.random() * 1.6, phase: Math.random() * Math.PI * 2,
    flash: 0, alive: true,
  };
  sim.enemies.push(e);
  return e;
}

export function createSim() {
  const sim = {
    zone: 'space',
    phaseIndex: 0,
    time: 0,
    score: 0,
    kills: 0,
    over: null, // 'victory' | 'defeat'
    freeFlight: false,
    invincible: false,
    player: {
      x: 0, y: 24, z: 300, yaw: 0, pitch: 0, roll: 0,
      speed: PLAYER.cruiseSpeed,
      hull: PLAYER.hull, shield: PLAYER.shield,
      shieldDelay: 0, laserCd: 0, missileCd: 0, hurtFlash: 0,
    },
    enemies: [],
    lasers: [],   // player projectiles
    bolts: [],    // enemy projectiles
    missiles: [],
    asteroids: asteroidField(),
    lockId: null,
    events: [],
    banner: null,
  };
  startPhase(sim, 0, true);
  return sim;
}

export function currentMission(sim) {
  return MISSIONS[Math.min(sim.phaseIndex, MISSIONS.length - 1)];
}

export function objectiveTarget(sim) {
  const mission = currentMission(sim);
  if (sim.over) return null;
  if (mission.id === 'descend') return { ...WORLD.descentGate, label: 'Descent gate' };
  if (mission.id === 'ascend') return { ...WORLD.ascentGate, label: 'Ascent gate' };
  if (mission.id === 'boss') {
    const boss = sim.enemies.find((e) => e.alive && e.kind === 'boss');
    if (boss) return { x: boss.x, y: boss.y, z: boss.z, label: labelOf('boss'), enemyId: boss.id };
  }
  const alive = sim.enemies.filter((e) => e.alive);
  if (!alive.length) return null;
  // Nearest living objective enemy.
  let best = alive[0], bestD = Infinity;
  for (const e of alive) {
    const d = dist3(sim.player, e);
    if (d < bestD) { bestD = d; best = e; }
  }
  return { x: best.x, y: best.y, z: best.z, label: labelOf(best.kind), enemyId: best.id };
}

export function labelOf(kind) {
  return { drone: 'Drone', fighter: 'Fighter', turret: 'Turret', boss: 'DREADNOUGHT' }[kind] || kind;
}

function setBanner(sim, title, detail) {
  sim.banner = { title, detail, until: sim.time + 4.2 };
  sim.events.push({ type: 'banner', title, detail });
}

function startPhase(sim, index, silent = false) {
  sim.phaseIndex = index;
  const mission = MISSIONS[index];
  if (!mission) return;
  sim.enemies = sim.enemies.filter((e) => e.alive && mission.id === 'boss' && e.kind === 'boss');
  if (mission.id === 'drones') {
    const spots = [
      [-150, 30, -160], [140, -20, -260], [-320, 60, -40],
      [330, 10, 60], [-60, -50, -430], [210, 80, -470],
    ];
    for (const [x, y, z] of spots) spawnEnemy(sim, 'drone', x, y, z);
  } else if (mission.id === 'planet') {
    const turrets = [[240, -420], [120, -300], [370, -540], [-260, -120], [-480, 260]];
    for (const [x, z] of turrets) {
      spawnEnemy(sim, 'turret', x, terrainHeight(x, z) + 9, z);
    }
    const fighters = [[-200, 150, -500], [420, 170, -200], [-520, 140, 120], [180, 190, 420]];
    for (const [x, y, z] of fighters) spawnEnemy(sim, 'fighter', x, y, z);
  } else if (mission.id === 'boss') {
    spawnEnemy(sim, 'boss', WORLD.bossSpawn.x, WORLD.bossSpawn.y, WORLD.bossSpawn.z);
    spawnEnemy(sim, 'drone', -120, 90, 430);
    spawnEnemy(sim, 'drone', 120, 170, 430);
  }
  if (!silent) {
    setBanner(sim, mission.title, mission.detail);
    sim.events.push({ type: 'objective' });
  }
}

function advancePhase(sim) {
  if (sim.phaseIndex >= MISSIONS.length - 1) {
    sim.over = 'victory';
    sim.score += Math.round(sim.player.hull) * 10;
    sim.events.push({ type: 'victory' });
    return;
  }
  startPhase(sim, sim.phaseIndex + 1);
}

// Zone transition: reposition the ship and clear projectiles. The renderer
// fades the screen; the sim swaps instantly at the fade midpoint.
export function transitionZone(sim, zone) {
  sim.zone = zone;
  sim.lasers.length = 0; sim.bolts.length = 0; sim.missiles.length = 0;
  sim.lockId = null;
  const p = sim.player;
  if (zone === 'planet') {
    p.x = 0; p.y = 210; p.z = 980; p.yaw = 0; p.pitch = -0.08;
  } else {
    p.x = 0; p.y = 60; p.z = 330; p.yaw = 0; p.pitch = 0;
  }
  p.speed = PLAYER.cruiseSpeed;
  sim.events.push({ type: 'zone', zone });
}

export function damagePlayer(sim, amount) {
  const p = sim.player;
  if (sim.over || sim.invincible) return;
  p.shieldDelay = PLAYER.shieldRegenDelay;
  p.hurtFlash = 1;
  const absorbed = Math.min(p.shield, amount);
  p.shield -= absorbed;
  p.hull -= (amount - absorbed);
  sim.events.push({ type: 'playerHit', amount });
  if (p.hull <= 0) {
    p.hull = 0;
    sim.over = 'defeat';
    sim.events.push({ type: 'defeat' });
    sim.events.push({ type: 'explosion', x: p.x, y: p.y, z: p.z, big: true });
  }
}

function damageEnemy(sim, e, amount) {
  if (!e.alive) return;
  e.hp -= amount;
  e.flash = 1;
  sim.events.push({ type: 'hit', x: e.x, y: e.y, z: e.z, enemyId: e.id });
  if (e.hp <= 0) {
    e.alive = false;
    sim.kills += 1;
    sim.score += ENEMIES[e.kind].score;
    sim.events.push({
      type: 'explosion', x: e.x, y: e.y, z: e.z,
      big: e.kind === 'boss' || e.kind === 'turret', kind: e.kind,
    });
    if (sim.lockId === e.id) sim.lockId = null;
    checkPhaseComplete(sim);
  }
}

function checkPhaseComplete(sim) {
  if (sim.over || sim.freeFlight) return;
  const mission = currentMission(sim);
  const alive = sim.enemies.some((e) => e.alive);
  if ((mission.id === 'drones' || mission.id === 'planet') && !alive) advancePhase(sim);
  else if (mission.id === 'boss') {
    const bossAlive = sim.enemies.some((e) => e.alive && e.kind === 'boss');
    if (!bossAlive) advancePhase(sim);
  }
}

function updateLock(sim) {
  const p = sim.player;
  const fwd = forwardOf(p.yaw, p.pitch);
  let best = null, bestScore = Infinity;
  for (const e of sim.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, dz = e.z - p.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > PLAYER.lockRange || d < 1) continue;
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d;
    const angle = Math.acos(clamp(dot, -1, 1));
    if (angle > PLAYER.lockCone) continue;
    const score = angle * 400 + d * 0.25;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  const newId = best ? best.id : null;
  if (newId !== sim.lockId && newId !== null) sim.events.push({ type: 'lock' });
  sim.lockId = newId;
}

export function lockedEnemy(sim) {
  return sim.enemies.find((e) => e.id === sim.lockId && e.alive) || null;
}

function fireLasers(sim) {
  const p = sim.player;
  const fwd = forwardOf(p.yaw, p.pitch);
  const right = { x: Math.cos(p.yaw), y: 0, z: -Math.sin(p.yaw) };
  const target = lockedEnemy(sim);
  for (const side of [-1, 1]) {
    const ox = p.x + right.x * 6.5 * side + fwd.x * 8;
    const oy = p.y - 0.6 + fwd.y * 8;
    const oz = p.z + right.z * 6.5 * side + fwd.z * 8;
    let dir = fwd;
    if (target) {
      // Gentle aim assist toward the locked target's predicted position.
      const d = dist3(p, target);
      const lead = d / PLAYER.laserSpeed;
      const tx = target.x + target.vx * lead - ox;
      const ty = target.y + target.vy * lead - oy;
      const tz = target.z + target.vz * lead - oz;
      const len = Math.hypot(tx, ty, tz) || 1;
      dir = { x: tx / len, y: ty / len, z: tz / len };
    }
    sim.lasers.push({
      x: ox, y: oy, z: oz,
      vx: dir.x * PLAYER.laserSpeed, vy: dir.y * PLAYER.laserSpeed, vz: dir.z * PLAYER.laserSpeed,
      life: PLAYER.laserLife,
    });
  }
  sim.events.push({ type: 'laser' });
}

function fireMissile(sim) {
  const p = sim.player;
  const target = lockedEnemy(sim);
  if (!target) { sim.events.push({ type: 'noLock' }); return false; }
  const fwd = forwardOf(p.yaw, p.pitch);
  sim.missiles.push({
    x: p.x, y: p.y - 2, z: p.z,
    vx: fwd.x * 60, vy: fwd.y * 60 - 6, vz: fwd.z * 60,
    targetId: target.id, life: 9,
  });
  sim.events.push({ type: 'missile' });
  return true;
}

function steerEnemy(sim, e, dt) {
  const def = ENEMIES[e.kind];
  const p = sim.player;
  if (e.kind === 'turret') {
    e.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z));
    e.vx = e.vy = e.vz = 0;
    return;
  }
  const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  // Approach until orbit distance, then strafe around the player.
  const radial = clamp((d - def.orbit) / 120, -0.7, 1);
  const strafeDir = Math.sin(sim.time * 0.35 + e.phase) > 0 ? 1 : -1;
  const tx = -dz / d * strafeDir, tz = dx / d * strafeDir;
  let vx = (dx / d * radial + tx * 0.75) * def.speed;
  let vy = (dy / d * radial + Math.sin(sim.time * 0.9 + e.phase) * 0.22) * def.speed;
  let vz = (dz / d * radial + tz * 0.75) * def.speed;
  if (e.kind === 'boss') { vx *= 0.4; vy = Math.sin(sim.time * 0.3) * 4; vz *= 0.4; }
  const blend = Math.min(1, dt * 1.6);
  e.vx += (vx - e.vx) * blend;
  e.vy += (vy - e.vy) * blend;
  e.vz += (vz - e.vz) * blend;
  e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
  if (sim.zone === 'planet' && e.kind === 'fighter') {
    const floor = terrainHeight(e.x, e.z) + 26;
    if (e.y < floor) e.y = floor;
    e.y = Math.min(e.y, WORLD.planetCeiling - 30);
  }
  const speed = Math.hypot(e.vx, e.vy, e.vz);
  if (speed > 4) {
    e.yaw = Math.atan2(-e.vx, -e.vz);
    e.pitch = Math.asin(clamp(e.vy / speed, -1, 1));
  }
}

function enemyFire(sim, e, dt) {
  const def = ENEMIES[e.kind];
  const p = sim.player;
  e.fireCd -= dt;
  const d = dist3(e, p);
  if (e.fireCd > 0 || d > def.fireRange || sim.over) return;
  const [lo, hi] = def.fireCd;
  e.fireCd = lo + Math.random() * (hi - lo);
  const shots = e.kind === 'boss' ? 3 : 1;
  for (let i = 0; i < shots; i++) {
    const boltSpeed = 240;
    const lead = d / boltSpeed * 0.72;
    const fwd = forwardOf(p.yaw, p.pitch);
    const spread = e.kind === 'boss' ? 26 : 15;
    const tx = p.x + fwd.x * p.speed * lead + (Math.random() - 0.5) * spread - e.x;
    const ty = p.y + fwd.y * p.speed * lead + (Math.random() - 0.5) * spread - e.y;
    const tz = p.z + fwd.z * p.speed * lead + (Math.random() - 0.5) * spread - e.z;
    const len = Math.hypot(tx, ty, tz) || 1;
    sim.bolts.push({
      x: e.x, y: e.y, z: e.z,
      vx: tx / len * boltSpeed, vy: ty / len * boltSpeed, vz: tz / len * boltSpeed,
      life: 3.2, damage: def.boltDamage,
    });
  }
  sim.events.push({ type: 'enemyFire', x: e.x, y: e.y, z: e.z });
}

// input: { steerX, steerY (-1..1), fire, boost, brake, missile (edge) }
export function stepSim(sim, input, dt) {
  if (dt <= 0) return;
  dt = Math.min(dt, 0.05);
  sim.time += dt;
  const p = sim.player;

  if (!sim.over) {
    p.yaw -= clamp(input.steerX || 0, -1, 1) * PLAYER.yawRate * dt;
    p.pitch = clamp(p.pitch + clamp(input.steerY || 0, -1, 1) * PLAYER.pitchRate * dt,
      -PLAYER.maxPitch, PLAYER.maxPitch);
    const targetRoll = clamp(input.steerX || 0, -1, 1) * -0.85;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 6);
    const targetSpeed = input.boost ? PLAYER.boostSpeed
      : input.brake ? PLAYER.brakeSpeed : PLAYER.cruiseSpeed;
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.8);
    const fwd = forwardOf(p.yaw, p.pitch);
    p.x += fwd.x * p.speed * dt;
    p.y += fwd.y * p.speed * dt;
    p.z += fwd.z * p.speed * dt;
  }

  // World bounds and collisions.
  if (sim.zone === 'space') {
    const d = Math.hypot(p.x, p.y, p.z + 60);
    if (d > WORLD.spaceBound) {
      const s = WORLD.spaceBound / d;
      p.x *= s; p.y *= s; p.z = (p.z + 60) * s - 60;
      sim.events.push({ type: 'boundWarning' });
    }
    for (const rock of sim.asteroids) {
      const dd = Math.hypot(p.x - rock.x, p.y - rock.y, p.z - rock.z);
      if (dd < rock.r + 4) {
        damagePlayer(sim, 9);
        const push = (rock.r + 14) / Math.max(dd, 0.1);
        p.x = rock.x + (p.x - rock.x) * push;
        p.y = rock.y + (p.y - rock.y) * push;
        p.z = rock.z + (p.z - rock.z) * push;
        sim.events.push({ type: 'crash' });
        break;
      }
    }
  } else {
    const half = WORLD.planetSize / 2 - 60;
    p.x = clamp(p.x, -half, half);
    p.z = clamp(p.z, -half, half);
    p.y = Math.min(p.y, WORLD.planetCeiling);
    const ground = Math.max(terrainHeight(p.x, p.z), 0) + 7;
    if (p.y < ground) {
      p.y = ground;
      if (p.pitch < 0.12) p.pitch = 0.12;
      damagePlayer(sim, 7);
      sim.events.push({ type: 'crash' });
    }
  }

  // Shield regen.
  p.shieldDelay = Math.max(0, p.shieldDelay - dt);
  if (p.shieldDelay === 0 && !sim.over) {
    p.shield = Math.min(PLAYER.shield, p.shield + PLAYER.shieldRegenPerSec * dt);
  }
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.4);
  p.laserCd -= dt;
  p.missileCd = Math.max(0, p.missileCd - dt);

  updateLock(sim);
  if (!sim.over && input.fire && p.laserCd <= 0) {
    fireLasers(sim);
    p.laserCd = PLAYER.laserCooldown;
  }
  if (!sim.over && input.missile && p.missileCd <= 0) {
    if (fireMissile(sim)) p.missileCd = PLAYER.missileCooldown;
  }

  for (const e of sim.enemies) {
    if (!e.alive) continue;
    e.flash = Math.max(0, e.flash - dt * 5);
    steerEnemy(sim, e, dt);
    enemyFire(sim, e, dt);
  }

  // Player lasers.
  for (const l of sim.lasers) {
    l.life -= dt;
    l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
    if (l.life <= 0) continue;
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      if (dist3(l, e) < e.radius + 3) {
        damageEnemy(sim, e, PLAYER.laserDamage);
        l.life = 0;
        break;
      }
    }
    if (sim.zone === 'planet' && l.life > 0 && l.y < Math.max(terrainHeight(l.x, l.z), 0)) l.life = 0;
  }
  sim.lasers = sim.lasers.filter((l) => l.life > 0);

  // Missiles home on their target.
  for (const m of sim.missiles) {
    m.life -= dt;
    const target = sim.enemies.find((e) => e.id === m.targetId && e.alive);
    const speed = Math.hypot(m.vx, m.vy, m.vz);
    const newSpeed = Math.min(PLAYER.missileSpeed, speed + 190 * dt);
    if (target) {
      const leadT = Math.hypot(target.x - m.x, target.y - m.y, target.z - m.z) / PLAYER.missileSpeed;
      const dx = target.x + target.vx * leadT - m.x;
      const dy = target.y + target.vy * leadT - m.y;
      const dz = target.z + target.vz * leadT - m.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const blend = Math.min(1, PLAYER.missileTurn * dt);
      m.vx += (dx / d * newSpeed - m.vx) * blend;
      m.vy += (dy / d * newSpeed - m.vy) * blend;
      m.vz += (dz / d * newSpeed - m.vz) * blend;
      if (Math.hypot(target.x - m.x, target.y - m.y, target.z - m.z) < target.radius + 11) {
        damageEnemy(sim, target, PLAYER.missileDamage);
        sim.events.push({ type: 'explosion', x: m.x, y: m.y, z: m.z, big: false });
        m.life = 0;
      }
    }
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
  }
  sim.missiles = sim.missiles.filter((m) => m.life > 0);

  // Enemy bolts.
  for (const b of sim.bolts) {
    b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (!sim.over && dist3(b, p) < 8) {
      damagePlayer(sim, b.damage);
      b.life = 0;
    }
  }
  sim.bolts = sim.bolts.filter((b) => b.life > 0);

  // Gate transitions.
  if (!sim.over && !sim.freeFlight) {
    const mission = currentMission(sim);
    if (mission.id === 'descend' && dist3(p, WORLD.descentGate) < WORLD.gateRadius) {
      transitionZone(sim, 'planet');
      advancePhase(sim);
    } else if (mission.id === 'ascend' && dist3(p, WORLD.ascentGate) < WORLD.gateRadius) {
      transitionZone(sim, 'space');
      advancePhase(sim);
    }
  }
}

// Dev-mode / test jumps. Keeps the mission chain consistent.
export function jumpToPhase(sim, index) {
  const mission = MISSIONS[index];
  if (!mission) return;
  sim.over = null;
  sim.freeFlight = false;
  sim.enemies = [];
  if (sim.zone !== mission.zone) transitionZone(sim, mission.zone);
  startPhase(sim, index);
}

export function continueFreeFlight(sim) {
  sim.over = null;
  sim.freeFlight = true;
  sim.player.hull = Math.max(sim.player.hull, 60);
  sim.player.shield = PLAYER.shield;
  setBanner(sim, 'Free flight', 'The planet is safe. Fly wherever you like.');
}
