// Pure game rules — no DOM, no Three.js. Unit tested in tests/logic.test.js.
import { ENEMIES, DIFFICULTIES } from './config.js?v=1.0.0';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
}

// Damage dealt to an enemy. Upper hit zone = headshot (x2), overcharge x2.
export function shotDamage(weapon, { headshot = false, overcharge = false } = {}) {
  return weapon.damage * (headshot ? 2 : 1) * (overcharge ? 2 : 1);
}

export function enemyHp(type, difficulty) {
  return Math.round(ENEMIES[type].hp * difficulty.hpMul);
}

export function killScore(type, difficulty, headshot = false) {
  const base = ENEMIES[type].score;
  return Math.round(base * difficulty.scoreMul * (headshot ? 1.5 : 1));
}

// Expand a spawn table [['scout',4],...] into a flat type list.
export function expandSpawns(spawns = []) {
  const out = [];
  for (const [type, n] of spawns) for (let i = 0; i < n; i++) out.push(type);
  return out;
}

// Is the current objective complete?
export function objectiveDone(objective, progress) {
  switch (objective.type) {
    case 'clear': return progress.alive === 0 && progress.spawned > 0;
    case 'boss': return progress.bossDead === true;
    case 'activate': return progress.channel >= objective.channel;
    case 'collect': return progress.collected >= objective.count;
    default: return false;
  }
}

// Channel only advances while the player stays in radius; decays slowly out.
export function channelStep(current, inRadius, dt, needed) {
  const next = inRadius ? current + dt : current - dt * 0.35;
  return clamp(next, 0, needed);
}

// EMP readiness fraction 0..1.
export function empFraction(readyAt, now, cooldown) {
  if (now >= readyAt) return 1;
  return clamp(1 - (readyAt - now) / cooldown, 0, 1);
}

// Stars for a finished mission from remaining health fraction.
export function starsFor(hpFraction) {
  if (hpFraction >= 0.7) return 3;
  if (hpFraction >= 0.35) return 2;
  return 1;
}

// Boss phase from health fraction: 1 calm, 2 barrage, 3 enraged+summons.
export function bossPhase(hpFraction) {
  if (hpFraction > 0.66) return 1;
  if (hpFraction > 0.33) return 2;
  return 3;
}

// Next mission index in campaign, or -1 when the campaign is finished.
export function nextMission(index, total) {
  return index + 1 < total ? index + 1 : -1;
}

// AABB push-out for a circle vs boxes [{x,z,hw,hd}]. Returns corrected [x,z].
export function collideBoxes(x, z, radius, boxes) {
  for (const b of boxes) {
    const dx = x - clamp(x, b.x - b.hw, b.x + b.hw);
    const dz = z - clamp(z, b.z - b.hd, b.z + b.hd);
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2);
      x += (dx / d) * (radius - d);
      z += (dz / d) * (radius - d);
    } else {
      // Centre inside the box: push out along the smallest penetration axis.
      const px = b.hw + radius - Math.abs(x - b.x);
      const pz = b.hd + radius - Math.abs(z - b.z);
      if (px < pz) x += (x >= b.x ? px : -px);
      else z += (z >= b.z ? pz : -pz);
    }
  }
  return [x, z];
}

export function clampToArena(x, z, arena, radius) {
  return [
    clamp(x, -arena[0] / 2 + radius, arena[0] / 2 - radius),
    clamp(z, -arena[1] / 2 + radius, arena[1] / 2 - radius),
  ];
}
