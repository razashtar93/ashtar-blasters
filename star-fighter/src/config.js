// Starfighter: Guardians of the Planet — content and tuning as data.
// Player-facing text is English (Raz's choice for this game, 2026-12-24);
// development material is English too.
export const VERSION = '1.1.0';

export const PLAYER = {
  hull: 100,
  shield: 60,
  shieldRegenPerSec: 7,
  shieldRegenDelay: 4,
  cruiseSpeed: 62,
  boostSpeed: 118,
  brakeSpeed: 34,
  yawRate: 1.55, // rad/s at full stick
  pitchRate: 1.25,
  maxPitch: 1.15,
  laserCooldown: 0.14,
  laserDamage: 9,
  laserSpeed: 520,
  laserLife: 1.15,
  missileCooldown: 2.6,
  missileDamage: 46,
  missileSpeed: 150,
  missileTurn: 3.4,
  lockRange: 560,
  lockCone: 0.5, // radians from nose
};

export const ENEMIES = {
  drone:   { hp: 26,  radius: 7,  speed: 46, fireRange: 340, fireCd: [1.5, 2.6], boltDamage: 5,  score: 150, orbit: 95 },
  fighter: { hp: 42,  radius: 8,  speed: 74, fireRange: 380, fireCd: [1.2, 2.1], boltDamage: 6,  score: 300, orbit: 120 },
  turret:  { hp: 55,  radius: 11, speed: 0,  fireRange: 430, fireCd: [1.1, 1.9], boltDamage: 7,  score: 250, orbit: 0 },
  boss:    { hp: 620, radius: 46, speed: 13, fireRange: 620, fireCd: [0.55, 0.9], boltDamage: 8, score: 3000, orbit: 260 },
};

export const MISSIONS = [
  { id: 'drones',  zone: 'space',  title: 'Clear the asteroid belt', detail: 'Destroy the rogue drones hiding in the belt.' },
  { id: 'descend', zone: 'space',  title: 'Descend to the planet', detail: 'Fly through the descent gate above the planet.' },
  { id: 'planet',  zone: 'planet', title: 'Silence the ground defenses', detail: 'Destroy the turrets and the enemy fighters guarding them.' },
  { id: 'ascend',  zone: 'planet', title: 'Return to orbit', detail: 'Climb through the ascent gate back into space.' },
  { id: 'boss',    zone: 'space',  title: 'Destroy the capital ship', detail: 'The Dreadnought is here. Bring it down, Guardian.' },
];

export const WORLD = {
  spaceBound: 980,          // soft sphere radius in the space sector
  planetSize: 2800,         // terrain is planetSize x planetSize
  planetCeiling: 460,
  descentGate: { x: 0, y: 30, z: -330 },
  ascentGate: { x: 0, y: 300, z: -980 },
  bossSpawn: { x: 0, y: 130, z: 560 },
  gateRadius: 52,
};

// Deterministic hash noise so the simulation, the terrain mesh and the tests
// all agree on the same world without shipping a heightmap file.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(x * freq, z * freq);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm; // 0..1
}

// Planet terrain height. Ocean floor is below 0, beaches near 2, snow-capped
// mountains up to ~150. A carved river valley winds through the middle.
export function terrainHeight(x, z) {
  const s = WORLD.planetSize;
  const nx = x / s + 0.5, nz = z / s + 0.5;
  const continent = fbm(nx * 3.1 + 7.3, nz * 3.1 + 2.9, 4);      // land vs ocean
  const hills = fbm(nx * 11 + 1.7, nz * 11 + 8.4, 4);
  const ridge = 1 - Math.abs(2 * fbm(nx * 5.2 + 4.1, nz * 5.2 + 6.6, 4) - 1);
  let h = (continent - 0.42) * 120 + (hills - 0.5) * 26;
  h += Math.pow(Math.max(0, ridge - 0.62) / 0.38, 2) * 130;     // mountain ranges
  // River: distance to a winding center line, carve a channel to water level.
  const riverX = Math.sin(nz * 9.0) * 260 + Math.sin(nz * 23.0) * 70;
  const riverDist = Math.abs(x - riverX);
  if (h > 1 && riverDist < 90) {
    const t = 1 - riverDist / 90;
    h = h * (1 - t * t) + 0.6 * (t * t);
  }
  // Flatten a landing plain around the main base so turrets sit on ground.
  const baseDist = Math.hypot(x - 240, z + 420);
  if (baseDist < 300) {
    const t = Math.max(0, 1 - baseDist / 300);
    h = h * (1 - t * 0.85) + 14 * (t * 0.85);
  }
  // Island falloff: edges sink into ocean so the world reads as an island.
  const edge = Math.max(Math.abs(nx - 0.5), Math.abs(nz - 0.5)) * 2;
  if (edge > 0.78) h -= (edge - 0.78) / 0.22 * 90;
  return h;
}

// Biome by height + moisture. Returns [r,g,b] in 0..1 for vertex colors and
// a name the tests can assert on.
export function biomeAt(x, z, h = terrainHeight(x, z)) {
  const s = WORLD.planetSize;
  const moisture = fbm(x / s * 4.4 + 13.1, z / s * 4.4 + 3.7, 3);
  const desertBand = fbm(x / s * 2.2 + 21.5, z / s * 2.2 + 9.2, 2);
  if (h < 0.4) return { name: 'ocean-floor', color: [0.05, 0.20, 0.32] };
  if (h < 2.4) return { name: 'beach', color: [0.87, 0.76, 0.52] };
  if (h > 104) return { name: 'snow', color: [0.94, 0.96, 1.0] };
  if (h > 70) return { name: 'rock', color: [0.34, 0.32, 0.35] };
  if (desertBand > 0.55 && moisture < 0.62) {
    const dune = 0.92 + 0.14 * Math.sin(x * 0.05 + z * 0.021);
    return { name: 'desert', color: [0.88 * dune, 0.66 * dune, 0.36 * dune] };
  }
  if (moisture > 0.52) return { name: 'forest', color: [0.07, 0.32, 0.13] };
  return { name: 'grass', color: [0.20, 0.48, 0.16] };
}

// Asteroid belt: deterministic ring the player weaves through. The sim uses
// the same list for collision; the renderer instances meshes from it.
export function asteroidField(count = 340) {
  const rocks = [];
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < count; i++) {
    const angle = rnd() * Math.PI * 2;
    const radius = 400 + (rnd() - 0.5) * 190;
    rocks.push({
      x: Math.cos(angle) * radius,
      y: (rnd() - 0.5) * 130 + Math.sin(angle * 3) * 26,
      z: Math.sin(angle) * radius - 60,
      r: 5 + rnd() * 15,
      spin: (rnd() - 0.5) * 0.9,
      phase: rnd() * Math.PI * 2,
    });
  }
  return rocks;
}

// Level of detail (LOD): professionals swap detailed meshes for simple
// impostors with distance, because a far object covers few pixels and its
// detail is invisible anyway. Pure function so tests can pin the bands:
// 0 = full detail (near), 1 = simplified (mid), 2 = impostor / culled (far).
export const LOD = {
  treeNear: 720, treeFar: 1750,       // detailed tree -> single-cone impostor
  asteroidNear: 620, asteroidFar: 1500, // displaced rock -> plain polyhedron
  propNear: 560, propFar: 1100,       // bushes/cacti/flowers culled beyond
};
export function lodLevel(distance, near, far) {
  if (distance <= near) return 0;
  if (distance <= far) return 1;
  return 2;
}
