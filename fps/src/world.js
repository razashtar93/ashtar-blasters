// Three.js scene construction: arena, props, character models, effects.
// Reads config, never mutates game state. Engine owns the simulation.
import * as THREE from "three";
import { ARENA, VERSION } from "./config.js?v=1.1.0";

const mat = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, ...opts });
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function ball(r, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color));
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 14), mat(color));
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}

// Pixar character billboard: a THREE.Sprite that always faces the camera.
// The primitive model stays visible as a fallback until the texture loads
// (and forever if it fails), then the drawn character replaces it.
export function characterSprite(url, height, centerY, groundShadow = false) {
  const group = new THREE.Group();
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
  sprite.position.y = centerY;
  sprite.visible = false;
  group.add(sprite);
  if (groundShadow) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; disc.visible = false;
    group.add(disc); group.userData.disc = disc;
  }
  new THREE.TextureLoader().load(`${url}?v=${VERSION}`, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const aspect = tex.image.width / tex.image.height;
    sprite.material.map = tex;
    sprite.material.needsUpdate = true;
    sprite.scale.set(height * aspect, height, 1);
    sprite.visible = true;
    if (group.userData.disc) group.userData.disc.visible = true;
    group.userData.onReady?.();
  }, undefined, () => { /* keep the primitive fallback */ });
  return group;
}
// Warm the HTTP cache so boss/Sansa sprites appear without a pop-in.
export function preloadSprites(urls) {
  for (const url of urls) { const img = new Image(); img.src = `${url}?v=${VERSION}`; }
}

// Cute primitive characters, readable at distance, distinct silhouettes.
// With a spriteUrl (bosses, Sansa) the Pixar billboard replaces the
// primitive once loaded; the primitive is the load/failure fallback.
export function buildCharacter(kind, color, spriteUrl = null) {
  const g = new THREE.Group();
  const skin = 0xf2c79b;
  if (kind === "bear") {
    g.add(ball(0.55, color, 0, 0.85, 0));                 // belly
    g.add(ball(0.38, color, 0, 1.62, 0));                 // head
    g.add(ball(0.14, color, -0.3, 1.95, 0), ball(0.14, color, 0.3, 1.95, 0)); // ears
    g.add(ball(0.2, 0xffffff, 0, 1.0, 0.45));             // heart patch
    g.add(ball(0.16, color, -0.62, 1.15, 0), ball(0.16, color, 0.62, 1.15, 0)); // arms up = dancing
    g.children.at(-2).position.y = 1.55; g.children.at(-1).position.y = 1.55;
    g.add(cyl(0.16, 0.2, 0.5, color, -0.25, 0.25, 0), cyl(0.16, 0.2, 0.5, color, 0.25, 0.25, 0));
    const phones = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20, Math.PI), mat(0x111827));
    phones.position.set(0, 1.68, 0); g.add(phones);
  } else if (kind === "biker") {
    g.add(cyl(0.34, 0.42, 0.85, 0x111827, 0, 0.85, 0));   // vest body
    g.add(ball(0.34, 0x38bdf8, 0, 1.55, 0));              // blue head
    g.add(cyl(0.05, 0.36, 0.55, 0xffffff, 0, 1.98, 0));   // white hat
    g.add(box(0.52, 0.14, 0.1, 0x111827, 0, 1.58, 0.3));  // sunglasses
    g.add(ball(0.22, 0xffffff, 0, 1.28, 0.22));           // beard
    g.add(cyl(0.13, 0.16, 0.55, 0x1d4ed8, -0.22, 0.28, 0), cyl(0.13, 0.16, 0.55, 0x1d4ed8, 0.22, 0.28, 0));
    g.add(ball(0.15, 0x38bdf8, -0.5, 1.05, 0), ball(0.15, 0x38bdf8, 0.5, 1.05, 0));
  } else if (kind === "ranger") {
    g.add(cyl(0.36, 0.44, 0.9, 0xf8fafc, 0, 0.9, 0));     // white armor
    g.add(box(0.5, 0.34, 0.12, 0x22c55e, 0, 1.05, 0.36)); // chest plate
    g.add(ball(0.32, skin, 0, 1.62, 0));
    const dome = ball(0.44, 0xa5f3fc, 0, 1.66, 0);
    dome.material = new THREE.MeshLambertMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.35 });
    g.add(dome);
    g.add(box(0.16, 0.7, 0.05, 0x7c3aed, -0.55, 1.25, -0.15), box(0.16, 0.7, 0.05, 0x7c3aed, 0.55, 1.25, -0.15)); // wings
    g.add(cyl(0.14, 0.18, 0.55, 0x7c3aed, -0.22, 0.28, 0), cyl(0.14, 0.18, 0.55, 0x7c3aed, 0.22, 0.28, 0));
  } else if (kind === "lion") {
    g.add(ball(0.42, 0xfbbf24, 0, 0.62, 0));
    g.add(ball(0.34, 0xf59e0b, 0, 1.05, 0.25));
    g.add(ball(0.42, 0xb45309, 0, 1.05, 0.05));           // mane behind head
    g.children.at(-1).scale.z = 0.55;
    g.add(cyl(0.11, 0.14, 0.45, 0xfbbf24, -0.22, 0.22, 0.18), cyl(0.11, 0.14, 0.45, 0xfbbf24, 0.22, 0.22, 0.18),
          cyl(0.11, 0.14, 0.45, 0xfbbf24, -0.22, 0.22, -0.25), cyl(0.11, 0.14, 0.45, 0xfbbf24, 0.22, 0.22, -0.25));
  } else if (kind === "sansa") {
    g.add(ball(0.42, 0xd6a35c, 0, 0.62, 0));
    g.add(ball(0.3, 0xd6a35c, 0, 0.95, 0.42));
    g.add(ball(0.13, 0xb45309, -0.24, 1.18, 0.35), ball(0.13, 0xb45309, 0.24, 1.18, 0.35)); // ears
    g.add(ball(0.14, 0xffffff, 0, 0.82, 0.68));           // muzzle
    const cape = box(0.85, 1.0, 0.06, 0xdc2626, 0, 0.85, -0.5); cape.rotation.x = 0.5; g.add(cape);
    g.add(cyl(0.1, 0.13, 0.45, 0xd6a35c, -0.2, 0.22, 0.2), cyl(0.1, 0.13, 0.45, 0xd6a35c, 0.2, 0.22, 0.2),
          cyl(0.1, 0.13, 0.45, 0xd6a35c, -0.2, 0.22, -0.25), cyl(0.1, 0.13, 0.45, 0xd6a35c, 0.2, 0.22, -0.25));
  } else { // boss / hero humanoid, color-coded, prop by kind
    g.add(cyl(0.38, 0.46, 0.95, color, 0, 0.95, 0));
    g.add(ball(0.34, skin, 0, 1.72, 0));
    g.add(ball(0.36, 0x292524, 0, 1.84, -0.06));          // hair
    g.children.at(-1).scale.y = 0.72;
    g.add(cyl(0.14, 0.17, 0.6, 0x1f2937, -0.23, 0.3, 0), cyl(0.14, 0.17, 0.6, 0x1f2937, 0.23, 0.3, 0));
    g.add(ball(0.15, skin, -0.55, 1.15, 0), ball(0.15, skin, 0.55, 1.15, 0));
    if (kind === "ohad") {
      const guitar = box(0.85, 0.16, 0.5, 0xdc2626, 0.25, 1.0, 0.42); guitar.rotation.z = -0.5; g.add(guitar);
      g.add(box(1.0, 0.09, 0.12, 0x78350f, 0.75, 1.32, 0.42));
    } else if (kind === "eitan") {
      g.add(ball(0.4, 0x111827, 0, 1.78, 0));             // helmet
      g.children.at(-1).scale.y = 0.85;
      g.add(box(0.6, 0.16, 0.08, 0x38bdf8, 0, 1.72, 0.36)); // visor
    } else if (kind === "raz") {
      g.add(box(0.62, 0.44, 0.08, 0x111827, 0, 1.05, 0.44)); // laptop shield
      g.add(box(0.5, 0.34, 0.02, 0x38bdf8, 0, 1.05, 0.49));
      g.add(ball(0.16, 0xfacc15, 0, 2.18, 0));            // crown-ish star
    }
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  if (!spriteUrl) return g;
  const wrapper = new THREE.Group();
  const isSansa = kind === "sansa";
  const billboard = characterSprite(spriteUrl, isSansa ? 1.15 : 2.15,
    isSansa ? 0.62 : 1.08, !isSansa);
  billboard.userData.onReady = () => { g.visible = false; };
  wrapper.add(g, billboard);
  return wrapper;
}

export function buildViewmodel(color) {
  const g = new THREE.Group();
  const body = cyl(0.055, 0.07, 0.52, color, 0, 0, 0); body.rotation.x = Math.PI / 2; g.add(body);
  const tank = ball(0.11, 0xa5f3fc, 0, 0.1, 0.05);
  tank.material = new THREE.MeshLambertMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.55 });
  g.add(tank);
  g.add(cyl(0.09, 0.05, 0.16, 0xfacc15, 0, 0, -0.32)).children;
  g.children.at(-1).rotation.x = Math.PI / 2;
  const grip = box(0.07, 0.2, 0.09, 0x292524, 0, -0.13, 0.12); grip.rotation.x = 0.35; g.add(grip);
  g.position.set(0.24, -0.22, -0.55); g.scale.setScalar(0.62);
  return g;
}

// Arena with cover. Returns colliders [{x,z,hw,hd}] for logic.collideCircle.
export function buildArena(scene, mission) {
  scene.background = new THREE.Color(mission.sky);
  scene.fog = new THREE.Fog(mission.fog, 30, 95);
  scene.add(new THREE.HemisphereLight(0xffffff, mission.ground, 0.95));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(18, 30, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -34;
  sun.shadow.camera.right = sun.shadow.camera.top = 34;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.half * 2 + 30, ARENA.half * 2 + 30), mat(mission.ground));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // Checker tiles for depth perception
  for (let x = -ARENA.half; x < ARENA.half; x += 4)
    for (let z = -ARENA.half; z < ARENA.half; z += 4)
      if (((x + z) / 4) % 2 === 0) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), mat(mission.accent, { transparent: true, opacity: 0.13 }));
        t.rotation.x = -Math.PI / 2; t.position.set(x + 2, 0.02, z + 2); t.receiveShadow = true; scene.add(t);
      }
  const colliders = [];
  const addBox = (w, h, d, color, x, z, y = h / 2) => {
    scene.add(box(w, h, d, color, x, y, z));
    colliders.push({ x, z, hw: w / 2, hd: d / 2 });
  };
  // Perimeter walls with accent trim
  const H = ARENA.half;
  for (const [w, d, x, z] of [[H * 2 + 2, 1, 0, -H - 0.5], [H * 2 + 2, 1, 0, H + 0.5], [1, H * 2 + 2, -H - 0.5, 0], [1, H * 2 + 2, H + 0.5, 0]]) {
    scene.add(box(w, ARENA.wallH, d, mission.fog, x, ARENA.wallH / 2, z));
    scene.add(box(w === 1 ? 1.2 : w, 0.35, d === 1 ? 1.2 : d, mission.accent, x, ARENA.wallH + 0.15, z));
  }
  // Cover layout: symmetric crates, pillars, a centre stage
  const crate = 0x92400e;
  for (const [x, z] of [[-10, -8], [10, -8], [-10, 8], [10, 8], [-16, 0], [16, 0], [-6, -16], [6, 16]]) {
    addBox(2.4, 1.5, 2.4, crate, x, z);
    addBox(1.6, 1.2, 1.6, mission.accent, x, z, 2.1);
  }
  for (const [x, z] of [[-6, -14], [6, 14], [-14, 6], [14, -6]]) addBox(1.4, 3.6, 1.4, 0x475569, x, z);
  addBox(7, 0.7, 7, mission.accent, 0, 0, 0.35); // centre stage (boss entrance)
  // Theme props
  if (mission.id === "ohad") {
    for (const x of [-20, 20]) { addBox(3, 5, 2, 0x111827, x, -20); scene.add(cyl(0.9, 0.9, 0.3, 0x374151, x, 3.4, -18.9)); scene.children.at(-1).rotation.x = Math.PI / 2; }
    for (let i = 0; i < 14; i++) scene.add(ball(0.22, [0xfacc15, 0xec4899, 0x38bdf8][i % 3], -22 + i * 3.4, 6.4, -24));
  } else if (mission.id === "eitan") {
    for (let i = 0; i < 8; i++) scene.add(cyl(0.08, 0.42, 0.9, 0xf97316, -21 + i * 6, 0.45, i % 2 ? 20 : -20));
    for (const [x, z] of [[-20, 14], [20, -14]]) { addBox(4.4, 1.1, 2, 0x2563eb, x, z, 0.75); addBox(2.4, 0.9, 1.8, 0x93c5fd, x, z, 1.7); }
  } else {
    const colors = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xec4899];
    for (let i = 0; i < 10; i++) addBox(1.8, 1.8, 1.8, colors[i % 5], -22 + i * 4.8, i % 2 ? 22 : -22, 0.9);
    for (const [x, z] of [[-20, -20], [20, 20]]) scene.add(ball(1.5, 0xec4899, x, 1.5, z));
  }
  // Stars / sky sparkle
  const starGeo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 350; i++) pts.push((Math.random() - 0.5) * 220, 18 + Math.random() * 60, (Math.random() - 0.5) * 220);
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55 })));
  return colliders;
}

export function emojiSprite(emoji, size = 1) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"); g.font = "96px serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(emoji, 64, 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  s.scale.set(size, size, 1);
  return s;
}
