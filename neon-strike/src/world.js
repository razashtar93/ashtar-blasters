// Three.js scene construction: mission arenas, props, enemy meshes, gun.
// Pure presentation — no gameplay rules here.
import * as THREE from 'three';
import { ENEMIES } from './config.js?v=1.0.1';

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.25, ...opts });
const glow = (color) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.4 });

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

// Deterministic pseudo-random so arenas look the same every run.
function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Builds a mission arena. Returns { group, obstacles:[{x,z,hw,hd}] }.
export function buildArena(mission) {
  const [W, D] = mission.arena;
  const group = new THREE.Group();
  const obstacles = [];
  const rand = rng(mission.id.length * 977 + W);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 60, D + 60), mat(mission.ground, { roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);
  const grid = new THREE.GridHelper(Math.max(W, D), Math.max(W, D) / 2, mission.accent, 0x1e293b);
  grid.material.transparent = true; grid.material.opacity = 0.35;
  grid.position.y = 0.02;
  group.add(grid);

  // Perimeter walls with neon trim.
  const wallMat = mat(0x1f2438);
  const trimMat = glow(mission.accent);
  const mkWall = (w, d, x, z) => {
    group.add(box(w, 3.2, d, wallMat, x, 1.6, z));
    group.add(box(w === 0.6 ? 0.7 : w, 0.14, d === 0.6 ? 0.7 : d, trimMat, x, 3.25, z));
  };
  mkWall(W + 1.2, 0.6, 0, -D / 2 - 0.3); mkWall(W + 1.2, 0.6, 0, D / 2 + 0.3);
  mkWall(0.6, D + 1.2, -W / 2 - 0.3, 0); mkWall(0.6, D + 1.2, W / 2 + 0.3, 0);

  // Cover blocks scattered away from spawn (south centre) and terminals.
  const coverMat = mat(0x334155);
  const coverMat2 = mat(0x475569);
  const spots = [
    [-W / 4, -D / 5], [W / 4, -D / 5], [-W / 4, D / 5], [W / 4, D / 5],
    [-7, -D / 6], [-W / 3, 0], [W / 3, 0], [7, D / 4],
  ];
  for (const [x, z] of spots) {
    const tall = rand() > 0.5;
    const h = tall ? 2.4 : 1.15;
    const b = box(3.4, h, 1.6, rand() > 0.5 ? coverMat : coverMat2, x, h / 2, z);
    group.add(b);
    group.add(box(3.5, 0.09, 0.18, trimMat, x, h + 0.04, z + 0.76));
    obstacles.push({ x, z, hw: 1.7, hd: 0.8, h });
  }

  if (mission.id === 'rooftops') {
    // City skyline silhouettes + antennas + AC units.
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const dist = 55 + rand() * 45;
      const h = 12 + rand() * 34;
      const b = box(7 + rand() * 7, h, 7, mat(0x2b2148), Math.cos(ang) * dist, h / 2 - 6, Math.sin(ang) * dist);
      group.add(b);
      if (rand() > 0.5) group.add(box(0.3, 0.3, 0.3, glow(0xfacc15), b.position.x, h - 5.5, b.position.z));
    }
    for (const [x, z] of [[-18, 8], [18, 6], [-6, -14], [10, 12]]) {
      group.add(box(2.6, 1.5, 2.6, mat(0x64748b), x, 0.75, z));
      obstacles.push({ x, z, hw: 1.3, hd: 1.3, h: 1.5 });
    }
    for (const x of [-20, 20]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 7), mat(0x94a3b8));
      pole.position.set(x, 3.5, -14); group.add(pole);
      group.add(box(0.35, 0.35, 0.35, glow(0xff3860), x, 7.1, -14));
    }
  } else if (mission.id === 'metro') {
    // Pillars, rails, hanging light strips.
    for (let x = -W / 2 + 6; x < W / 2; x += 10) {
      for (const z of [-D / 2 + 3, D / 2 - 3]) {
        group.add(box(1.4, 7, 1.4, mat(0x1c3a44), x, 3.5, z));
        group.add(box(1.5, 0.18, 1.5, trimMat, x, 5.6, z));
        obstacles.push({ x, z, hw: 0.7, hd: 0.7, h: 7 });
      }
    }
    for (const z of [-4, 4]) {
      group.add(box(W, 0.08, 0.24, mat(0x9fb4c0, { metalness: 0.9 }), 0, 0.06, z - 0.7));
      group.add(box(W, 0.08, 0.24, mat(0x9fb4c0, { metalness: 0.9 }), 0, 0.06, z + 0.7));
    }
    for (let x = -W / 2 + 4; x < W / 2; x += 8) {
      group.add(box(4.5, 0.12, 0.5, glow(0xbdf3ff), x, 6.4, 0));
    }
    const train = box(16, 3.4, 3, mat(0x155e63), -14, 1.9, -D / 2 + 4.6);
    group.add(train);
    group.add(box(16, 0.5, 3.05, glow(0xfacc15), -14, 2.9, -D / 2 + 4.6));
    obstacles.push({ x: -14, z: -D / 2 + 4.6, hw: 8, hd: 1.5, h: 3.6 });
  } else {
    // Skyport: landing pad rings, crates, control tower, parked shuttle.
    for (const r of [6, 10, 14]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.22, r, 48),
        new THREE.MeshBasicMaterial({ color: mission.accent, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
      group.add(ring);
    }
    for (const [x, z] of [[-19, -12], [19, -12], [-19, 12], [19, 12], [-12, 0], [12, 0]]) {
      group.add(box(2.4, 2.4, 2.4, mat(0x5b3a52), x, 1.2, z));
      group.add(box(2.5, 0.14, 2.5, trimMat, x, 2.45, z));
      obstacles.push({ x, z, hw: 1.2, hd: 1.2, h: 2.4 });
    }
    const tower = box(4, 15, 4, mat(0x2a1f3a), -W / 2 - 9, 7.5, -D / 2 - 6);
    group.add(tower);
    group.add(box(5.4, 2, 5.4, glow(0x7dd3fc), -W / 2 - 9, 15.6, -D / 2 - 6));
    const shuttle = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 5, 4, 10), mat(0xcbd5e1));
    body.rotation.z = Math.PI / 2; shuttle.add(body);
    shuttle.add(box(2.6, 0.18, 5.5, mat(0x7c3aed), -2.4, 0, 0));
    shuttle.position.set(W / 2 - 4, 2.2, D / 2 - 5);
    shuttle.rotation.y = 0.5;
    group.add(shuttle);
  }
  return { group, obstacles };
}

export function buildTerminal(accent) {
  const g = new THREE.Group();
  g.add(box(1.1, 1.5, 0.7, mat(0x1e293b), 0, 0.75, 0));
  const screen = box(0.9, 0.7, 0.08, glow(accent), 0, 1.35, 0.36);
  screen.rotation.x = -0.35; g.add(screen);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.5, 9, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  beam.position.y = 5.5; g.add(beam);
  g.userData.beam = beam;
  return g;
}

export function buildCell() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), glow(0xfacc15));
  core.position.y = 1.1; g.add(core);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 24), glow(0x2dd4bf));
  halo.position.y = 1.1; halo.rotation.x = Math.PI / 2.4; g.add(halo);
  g.userData.spin = [core, halo];
  return g;
}

export function buildPickup(kind) {
  const colors = { health: 0x22c55e, ammo: 0xf59e0b, overcharge: 0xe879f9 };
  const g = new THREE.Group();
  g.add(box(0.62, 0.62, 0.62, mat(0x111827), 0, 0.75, 0));
  g.add(box(0.7, 0.16, 0.7, glow(colors[kind] || 0xffffff), 0, 0.75, 0));
  g.add(box(0.16, 0.7, 0.7, glow(colors[kind] || 0xffffff), 0, 0.75, 0));
  return g;
}

// Enemy meshes: group origin at ground under the enemy; userData.eye for
// charge telegraphs, userData.headY = headshot threshold height.
export function buildEnemyMesh(type) {
  const cfg = ENEMIES[type];
  const g = new THREE.Group();
  const body = mat(cfg.color);
  const dark = mat(0x1f2438);
  const eyeMat = glow(cfg.eye);
  let eye;
  if (type === 'scout') {
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), body);
    hull.scale.y = 0.78; hull.position.y = cfg.hover; g.add(hull);
    eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), eyeMat);
    eye.position.set(0, cfg.hover, 0.46); g.add(eye);
    for (const s of [-1, 1]) {
      const rotor = box(0.95, 0.05, 0.16, dark, s * 0.72, cfg.hover + 0.42, 0);
      rotor.name = 'rotor'; g.add(rotor);
      g.add(box(0.1, 0.34, 0.1, dark, s * 0.55, cfg.hover + 0.2, 0));
    }
    g.add(box(0.16, 0.5, 0.16, glow(0xff3860), 0, cfg.hover - 0.55, 0));
    g.userData.headY = cfg.hover + 0.18;
  } else if (type === 'rusher') {
    g.add(box(0.72, 0.95, 0.5, body, 0, 0.95, 0));
    const head = box(0.46, 0.42, 0.44, dark, 0, 1.68, 0); g.add(head);
    eye = box(0.36, 0.09, 0.05, eyeMat, 0, 1.72, 0.24); g.add(eye);
    for (const s of [-1, 1]) {
      const arm = box(0.18, 0.85, 0.18, dark, s * 0.5, 0.95, 0.18);
      arm.rotation.x = -0.7; arm.name = s < 0 ? 'armL' : 'armR'; g.add(arm);
      const leg = box(0.22, 0.55, 0.22, dark, s * 0.2, 0.28, 0);
      leg.name = s < 0 ? 'legL' : 'legR'; g.add(leg);
    }
    g.add(box(0.5, 0.14, 0.06, glow(0xfacc15), 0, 1.15, 0.27));
    g.userData.headY = 1.5;
  } else if (type === 'sentinel') {
    g.add(box(1.35, 1.5, 0.95, body, 0, 1.55, 0));
    g.add(box(0.62, 0.55, 0.6, dark, 0, 2.62, 0));
    eye = box(0.46, 0.12, 0.06, eyeMat, 0, 2.68, 0.32); g.add(eye);
    for (const s of [-1, 1]) {
      g.add(box(0.34, 1.35, 0.34, dark, s * 0.92, 1.5, 0));
      g.add(box(0.16, 0.16, 0.85, dark, s * 0.92, 0.95, 0.45)); // arm cannon
      const leg = box(0.4, 0.85, 0.4, dark, s * 0.38, 0.43, 0);
      leg.name = s < 0 ? 'legL' : 'legR'; g.add(leg);
    }
    g.add(box(0.9, 0.2, 0.08, glow(0xa78bfa), 0, 1.85, 0.5));
    g.userData.headY = 2.35;
  } else if (type === 'turret') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.7, 10), dark);
    base.position.y = 0.35; g.add(base);
    g.add(box(0.16, 0.9, 0.16, dark, 0, 1.1, 0));
    const headG = new THREE.Group(); headG.name = 'head'; headG.position.y = 1.72;
    headG.add(box(0.78, 0.55, 0.95, body, 0, 0, 0));
    eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), eyeMat.clone());
    eye.position.set(0, 0.05, 0.5); headG.add(eye);
    headG.add(box(0.14, 0.14, 0.9, dark, 0, -0.16, 0.75));
    g.add(headG);
    g.userData.headY = 1.5;
  } else { // titan
    g.add(box(2.5, 2.6, 1.7, body, 0, 3.1, 0));
    g.add(box(1.5, 0.8, 0.14, glow(0xfacc15), 0, 3.6, 0.88)); // core chest
    g.add(box(1.05, 0.9, 1.0, dark, 0, 4.95, 0));
    eye = box(0.8, 0.18, 0.08, eyeMat, 0, 5.05, 0.52); g.add(eye);
    for (const s of [-1, 1]) {
      g.add(box(0.72, 2.5, 0.72, dark, s * 1.75, 3.0, 0));
      g.add(box(0.34, 0.34, 1.7, dark, s * 1.75, 1.95, 0.7)); // cannons
      g.add(box(0.85, 0.5, 0.85, body, s * 1.75, 4.55, 0));   // missile pods
      const leg = box(0.8, 1.9, 0.8, dark, s * 0.75, 0.95, 0);
      leg.name = s < 0 ? 'legL' : 'legR'; g.add(leg);
    }
    g.userData.headY = 4.5;
  }
  g.userData.eye = eye;
  g.traverse((o) => { o.userData.enemyRoot = g; });
  return g;
}

// First-person gun viewmodel, rebuilt per weapon.
export function buildGun(weapon) {
  const g = new THREE.Group();
  const dark = mat(0x111827, { metalness: 0.6, roughness: 0.4 });
  const accent = glow(weapon.color);
  const long = weapon.id === 'rail' ? 0.95 : weapon.id === 'scatter' ? 0.55 : 0.72;
  g.add(box(0.09, 0.15, long, dark, 0, 0, -long / 2));
  g.add(box(0.07, 0.07, long * 0.7, accent, 0, 0.045, -long / 2));
  g.add(box(0.08, 0.22, 0.12, dark, 0, -0.16, -0.14));            // grip/mag
  g.add(box(0.05, 0.12, 0.05, dark, 0, 0.13, -long + 0.08));      // front sight
  if (weapon.id === 'rail') g.add(box(0.06, 0.06, 0.22, dark, 0, 0.14, -0.3)); // scope
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -long - 0.05);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  return g;
}
