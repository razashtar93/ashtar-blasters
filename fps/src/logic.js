// Pure game rules. No DOM, no Three.js — unit tested in Node.
import { ARENA } from "./config.js?v=1.1.0";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Player damage with shield absorbing first. Returns new hp/shield.
export function applyDamage(hp, shield, amount, noLose = false) {
  const absorbed = Math.min(shield, amount);
  const rest = amount - absorbed;
  let nextHp = hp - rest;
  if (noLose) nextHp = Math.max(1, nextHp);
  return { hp: Math.max(0, nextHp), shield: shield - absorbed, dead: nextHp <= 0 && !noLose };
}

export function enemyHpFor(base, diff) { return Math.max(1, Math.round(base * diff.enemyHp)); }
export function bossHpFor(mission, diff) { return Math.round(mission.bossHp * diff.bossHp); }
export function bossPhase(hp, maxHp) { return hp <= maxHp / 2 ? 2 : 1; }

// Wave composition: deterministic round-robin over the mission roster.
export function waveComposition(mission, waveIndex) {
  const count = mission.waves[waveIndex] || 0;
  return Array.from({ length: count }, (_, i) => mission.enemies[i % mission.enemies.length]);
}

// Spawn ring positions away from the player, inside the arena.
export function spawnPositions(count, player, rng = Math.random) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let p, tries = 0;
    do {
      const a = rng() * Math.PI * 2, r = 13 + rng() * 10;
      p = { x: clamp(Math.cos(a) * r, -ARENA.half + 2, ARENA.half - 2),
            z: clamp(Math.sin(a) * r, -ARENA.half + 2, ARENA.half - 2) };
      tries++;
    } while (dist2d(p, player) < 9 && tries < 12);
    out.push(p);
  }
  return out;
}

// One AI step: chase until in range, strafe a little, decide to attack.
// Returns {vx, vz, attack} — engine integrates and applies cooldowns.
export function aiStep(enemy, player, dt, diff) {
  const d = dist2d(enemy, player);
  const dx = (player.x - enemy.x) / (d || 1), dz = (player.z - enemy.z) / (d || 1);
  const speed = enemy.def.speed * diff.enemySpeed;
  let vx = 0, vz = 0;
  if (d > enemy.def.range) { vx = dx * speed; vz = dz * speed; }
  else if (enemy.def.ranged && d < enemy.def.range * 0.45) { vx = -dx * speed * 0.7; vz = -dz * speed * 0.7; }
  else { // strafe orbit in range so targets are not static
    const s = Math.sin(enemy.seed + enemy.age * 1.7) * speed * 0.55;
    vx = -dz * s; vz = dx * s;
  }
  const attack = d <= enemy.def.range * 1.15 && enemy.cooldown <= 0;
  return { vx, vz, attack, distance: d };
}

// AABB collision: push a circle (x,z,r) out of boxes [{x,z,hw,hd}].
export function collideCircle(pos, r, boxes) {
  for (const b of boxes) {
    const nx = clamp(pos.x, b.x - b.hw, b.x + b.hw);
    const nz = clamp(pos.z, b.z - b.hd, b.z + b.hd);
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 === 0) { pos.x = b.x + b.hw + r; continue; }
      const d = Math.sqrt(d2);
      pos.x = nx + (dx / d) * r; pos.z = nz + (dz / d) * r;
    }
  }
  pos.x = clamp(pos.x, -ARENA.half + r, ARENA.half - r);
  pos.z = clamp(pos.z, -ARENA.half + r, ARENA.half - r);
  return pos;
}

// Sphere-ish hit test for a projectile step segment vs enemy capsule.
export function segmentHitsSphere(a, b, center, radius) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = clamp(((center.x - a.x) * abx + (center.y - a.y) * aby + (center.z - a.z) * abz) /
    (abx * abx + aby * aby + abz * abz || 1), 0, 1);
  const px = a.x + abx * t, py = a.y + aby * t, pz = a.z + abz * t;
  return Math.hypot(center.x - px, center.y - py, center.z - pz) <= radius;
}

export function scoreForKill(def, headshot) { return def.score + (headshot ? 50 : 0); }
export function starsFor(hp, maxHp) { return hp > maxHp * 0.66 ? 3 : hp > maxHp * 0.33 ? 2 : 1; }

// Sansa meter: fills from kills, drains never; ready at 100.
export function sansaGain(meter, kills) { return clamp(meter + kills * 14, 0, 100); }
