// Three.js rendering: two zones (space sector + planet surface), the ship,
// enemies, projectiles and particles. Reads the sim, never mutates it.
import * as THREE from 'three';
import { WORLD, terrainHeight, biomeAt, fbm, hash2, LOD, lodLevel } from './config.js?v=1.1.0';
import { textures, envTexture, skyMaterial, waterMaterial, cloudLayer,
  addWind, bakeVerticalAO, createPostFX, gfxTime, sunDirection } from './gfx.js?v=1.1.0';

const V = () => new THREE.Vector3();
const tmpA = V(), tmpB = V(), tmpC = V();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpM = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture(inner, outer) {
  return canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, outer);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

// ---------------------------------------------------------------- ship ----
function buildPlayerShip() {
  const ship = new THREE.Group();
  const tex = textures();
  const hullMat = new THREE.MeshStandardMaterial({ map: tex.hull, metalness: 0.55, roughness: 0.38, envMapIntensity: 0.9 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.65, roughness: 0.3, envMapIntensity: 1.0 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3444, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.8 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  // Fuselage: tapered body + nose cone.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.9, 11, 14), hullMat);
  body.rotation.x = Math.PI / 2;
  ship.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 6.5, 14), accentMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -8.6;
  ship.add(nose);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 8.5), accentMat);
  spine.position.set(0, 1.15, 0.6);
  ship.add(spine);
  // Cockpit canopy.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.9, roughness: 0.05, emissive: 0x075985, emissiveIntensity: 0.7, envMapIntensity: 1.6 }),
  );
  canopy.scale.set(0.92, 0.72, 1.9);
  canopy.position.set(0, 1.05, -3.4);
  ship.add(canopy);
  // Swept wings with tip cannons.
  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0); wingShape.lineTo(7.6 * side, 3.4);
    wingShape.lineTo(8.4 * side, 4.6); wingShape.lineTo(0.6 * side, 2.2);
    wingShape.closePath();
    const wing = new THREE.Mesh(
      new THREE.ExtrudeGeometry(wingShape, { depth: 0.32, bevelEnabled: false }), hullMat);
    wing.rotation.x = Math.PI / 2;
    wing.position.set(0.8 * side, -0.25, -1.6);
    ship.add(wing);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.9), accentMat);
    stripe.position.set(4.4 * side, 0.02, 1.55);
    stripe.rotation.y = -0.42 * side;
    ship.add(stripe);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 4.6, 8), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(6.5 * side, -0.35, -0.6);
    ship.add(cannon);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), glowMat);
    muzzle.position.set(6.5 * side, -0.35, -2.9);
    ship.add(muzzle);
    // Engine nacelle + glow + trail cone.
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 5.4, 12), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(2.6 * side, 0.15, 3.4);
    ship.add(nacelle);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 8, 18), accentMat);
    ring.position.set(2.6 * side, 0.15, 6.0);
    ship.add(ring);
  }
  // Tail fin.
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(0, 3.1); finShape.lineTo(2.6, 0.4); finShape.closePath();
  const fin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.26, bevelEnabled: false }), accentMat);
  fin.rotation.y = Math.PI / 2;
  fin.position.set(0.13, 0.9, 2.4);
  ship.add(fin);
  // Engine glows + trails (scaled by speed in update).
  const trailTex = glowTexture('rgba(190,242,255,1)', 'rgba(56,189,248,0.55)');
  const trails = [];
  for (const side of [-1, 1]) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: trailTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    glow.scale.set(4.4, 4.4, 1);
    glow.position.set(2.6 * side, 0.15, 6.4);
    ship.add(glow);
    const trail = new THREE.Mesh(
      new THREE.ConeGeometry(0.85, 11, 14, 6, true),
      new THREE.ShaderMaterial({
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uOpacity: { value: 0.3 } },
        vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
          void main(){ vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalMatrix * normal;
            vView = -mv.xyz;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
          uniform float uOpacity;
          void main(){
            float fres = abs(dot(normalize(vNormal), normalize(vView)));
            float along = smoothstep(0.0, 0.55, vUv.y) * (0.35 + 0.65 * vUv.y);
            vec3 col = mix(vec3(0.1, 0.5, 1.0), vec3(0.75, 0.97, 1.0), vUv.y);
            gl_FragColor = vec4(col, uOpacity * along * fres);
          }`,
      }));
    trail.rotation.x = -Math.PI / 2;
    trail.position.set(2.6 * side, 0.15, 11.5);
    ship.add(trail);
    trails.push({ glow, trail });
  }
  // Navigation lights: red left, green right, blinking.
  const navL = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,120,120,1)', 'rgba(239,68,68,0.5)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  navL.scale.set(2, 2, 1); navL.position.set(-8.6, 0.2, 2.6); ship.add(navL);
  const navR = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(140,255,170,1)', 'rgba(34,197,94,0.5)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  navR.scale.set(2, 2, 1); navR.position.set(8.6, 0.2, 2.6); ship.add(navR);
  // Emissive running strips along the fuselage (bloom picks these up).
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 7.5),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    strip.position.set(1.55 * side, 0.55, 0.8);
    ship.add(strip);
  }
  const engineLight = new THREE.PointLight(0x38bdf8, 260, 85, 1.9);
  engineLight.position.set(0, 0.4, 8.5);
  ship.add(engineLight);
  ship.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ship.userData = { trails, navL, navR, engineLight };
  return ship;
}

function buildDrone() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ map: textures().darkHull, color: 0xb8c2d4, metalness: 0.8, roughness: 0.38, emissive: 0x000000, envMapIntensity: 0.9 });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(3.4), bodyMat);
  g.add(core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.55, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.7, roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2.4;
  g.add(ring);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
  eye.position.z = -2.8;
  g.add(eye);
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.4, 6), bodyMat);
    const a = i * Math.PI / 2;
    spike.position.set(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0.6);
    spike.rotation.z = a - Math.PI / 2;
    g.add(spike);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { bodyMat, ring, core };
  return g;
}

function buildFighter() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ map: textures().darkHull, color: 0xd88aa0, metalness: 0.8, roughness: 0.36, emissive: 0x000000, envMapIntensity: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.85, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 10, 10), bodyMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.5, 10), darkMat);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -7.6; g.add(nose);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff7847 }));
  eye.scale.set(0.9, 0.7, 1.7); eye.position.set(0, 0.85, -3); g.add(eye);
  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0); wingShape.lineTo(8.6 * side, -3.6);
    wingShape.lineTo(9.2 * side, -1.8); wingShape.lineTo(0.6 * side, 2.4);
    wingShape.closePath();
    const wing = new THREE.Mesh(
      new THREE.ExtrudeGeometry(wingShape, { depth: 0.3, bevelEnabled: false }), bodyMat);
    wing.rotation.x = Math.PI / 2;
    wing.position.set(0.7 * side, -0.2, -0.8);
    g.add(wing);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
    tip.position.set(9.0 * side, 0.1, 2.2);
    g.add(tip);
    const engine = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,190,140,1)', 'rgba(249,115,22,0.55)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    engine.scale.set(3.6, 3.6, 1);
    engine.position.set(1.7 * side, 0, 5.6);
    g.add(engine);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { bodyMat };
  return g;
}

function buildTurret() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ map: textures().darkHull, color: 0xc9a87c, metalness: 0.65, roughness: 0.5, emissive: 0x000000, envMapIntensity: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, metalness: 0.8, roughness: 0.45 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.5, 7, 8), bodyMat);
  base.position.y = -5.5; g.add(base);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(6.4, 1.1, 8, 20), darkMat);
  collar.rotation.x = Math.PI / 2; collar.position.y = -1.6; g.add(collar);
  const head = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5.6, 16, 12), bodyMat);
  dome.scale.y = 0.82; head.add(dome);
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 11, 8), darkMat);
    barrel.rotation.x = Math.PI / 2 - 0.28;
    barrel.position.set(2.6 * side, 1.6, -4.6);
    head.add(barrel);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
    tip.position.set(2.6 * side, 3.1, -9.6);
    head.add(tip);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
  eye.position.set(0, 0.6, -5.2); head.add(eye);
  g.add(head);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { bodyMat, head };
  return g;
}

function buildBoss() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: textures().darkHull, color: 0xd2dcee, metalness: 0.7, roughness: 0.42, emissive: 0x101a2e, emissiveIntensity: 0.8, envMapIntensity: 1.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.9, roughness: 0.42 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.7, roughness: 0.4 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(46, 15, 130), hullMat);
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(2, 16, 44, 4), hullMat);
  bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.5, 1, 0.55); bow.position.z = -86; g.add(bow);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 96), darkMat);
  spine.position.set(0, 11, -4); g.add(spine);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 18), hullMat);
  bridge.position.set(0, 20, 34); g.add(bridge);
  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(18, 4.5, 1.5),
    new THREE.MeshBasicMaterial({ color: 0xff7847 }));
  bridgeGlass.position.set(0, 23, 24.6); g.add(bridgeGlass);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(52, 5, 34), redMat);
    wing.position.set(44 * side, -3, 26);
    wing.rotation.z = -0.14 * side;
    g.add(wing);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(6, 7.5, 52, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(66 * side, -6, 26);
    g.add(pod);
    const engine = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,180,120,1)', 'rgba(249,115,22,0.6)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    engine.scale.set(26, 26, 1);
    engine.position.set(66 * side, -6, 54);
    g.add(engine);
    for (let i = 0; i < 3; i++) {
      const turret = new THREE.Mesh(new THREE.SphereGeometry(4.4, 10, 8), darkMat);
      turret.position.set(16 * side, 9, -44 + i * 30);
      g.add(turret);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 15, 6), darkMat);
      barrel.rotation.x = Math.PI / 2 - 0.35;
      barrel.position.set(16 * side, 12, -52 + i * 30);
      g.add(barrel);
    }
    // Running lights along the hull.
    for (let i = 0; i < 7; i++) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.85, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb020 : 0x67e8f9 }));
      light.position.set(23.4 * side, 3.5, -52 + i * 17);
      g.add(light);
    }
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(7.5, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  core.position.set(0, -2, -58);
  g.add(core);
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,140,120,1)', 'rgba(239,68,68,0.55)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  coreGlow.scale.set(58, 58, 1); coreGlow.position.copy(core.position); g.add(coreGlow);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(86, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.07,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  shield.scale.set(1.15, 0.62, 1.25);
  g.add(shield);
  // Core point light + emissive spine strips so the boss reads against space.
  const coreLight = new THREE.PointLight(0xff5040, 9000, 420, 1.8);
  coreLight.position.set(0, 6, -52);
  g.add(coreLight);
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 104),
      new THREE.MeshBasicMaterial({ color: 0xff7847 }));
    strip.position.set(23.3 * side, -4.5, 0);
    g.add(strip);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { bodyMat: hullMat, core, coreGlow, shield };
  return g;
}

// ------------------------------------------------------------- space ----
function planetTexture() {
  return canvasTexture(1024, 512, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / w * 6, ny = y / h * 3;
        const cont = fbm(nx + 7.3, ny + 2.9, 5);
        const moist = fbm(nx * 1.4 + 13.1, ny * 1.4 + 3.7, 3);
        const polar = Math.abs(y / h - 0.5) * 2;
        let r, gg, b;
        if (polar > 0.86) { r = 240; gg = 246; b = 252; }
        else if (cont < 0.47) { // ocean, deeper = darker
          const t = cont / 0.47;
          r = 14 + 26 * t; gg = 62 + 66 * t; b = 128 + 70 * t;
        } else if (cont < 0.5) { r = 222; gg = 199; b = 140; } // beach
        else if (moist > 0.55) { r = 34; gg = 104; b = 46; }   // forest
        else if (moist < 0.4) { r = 196; gg = 152; b = 88; }   // desert
        else { r = 84; gg = 140; b = 62; }                     // grass
        const i = (y * w + x) * 4;
        img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // Cloud swirls.
    g.globalAlpha = 0.5;
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 260; i++) {
      const x = hash2(i, 3) * w, y = hash2(i, 7) * h;
      const rw = 24 + hash2(i, 11) * 90;
      g.beginPath();
      g.ellipse(x, y, rw, rw * 0.22, hash2(i, 13) * 0.6 - 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

function buildSpaceScene(sim, env) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040c);
  if (env) scene.environment = env; // baked light probe for PBR reflections
  scene.add(new THREE.AmbientLight(0x9db4d8, 1.05));
  const sunLight = new THREE.DirectionalLight(0xfff2d8, 2.6);
  sunLight.position.set(-700, 420, -900);
  scene.add(sunLight);
  const fill = new THREE.DirectionalLight(0x60a5fa, 0.95);
  fill.position.set(500, -300, 600);
  scene.add(fill);

  // Starfield, two depths.
  for (const [count, radius, size] of [[2600, 3200, 2.2], [1400, 2400, 3.4]]) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = hash2(i, count) * Math.PI * 2;
      const phi = Math.acos(2 * hash2(i, count + 1) - 1);
      pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = radius * Math.cos(phi);
      pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      const tint = hash2(i, count + 2);
      col[i * 3] = 0.75 + tint * 0.25;
      col[i * 3 + 1] = 0.8 + tint * 0.15;
      col[i * 3 + 2] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size, sizeAttenuation: false, vertexColors: true, depthWrite: false,
      map: textures().softDot, transparent: true, blending: THREE.AdditiveBlending })));
  }
  // Milky-way band: dense faint stars along a tilted galactic plane.
  {
    const count = 2200, pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = hash2(i, 211) * Math.PI * 2;
      const spread = (hash2(i, 223) + hash2(i, 227) - 1) * 0.16;
      const r = 3050;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos[i * 3] = x;
      pos[i * 3 + 1] = Math.sin(a * 1.0 + 0.7) * r * 0.42 + spread * r;
      pos[i * 3 + 2] = z;
      const b = 0.25 + hash2(i, 229) * 0.5;
      col[i * 3] = b * 0.9; col[i * 3 + 1] = b * 0.95; col[i * 3 + 2] = b * 1.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: 2.6, sizeAttenuation: false, vertexColors: true, depthWrite: false,
      map: textures().softDot, transparent: true, blending: THREE.AdditiveBlending, opacity: 0.8 })));
  }
  // Nebula glows.
  const nebulaColors = [
    ['rgba(147,51,234,0.34)', -1500, 500, -2100, 1900],
    ['rgba(14,116,233,0.30)', 1700, -350, -1900, 1700],
    ['rgba(219,39,119,0.22)', 300, 900, -2400, 1500],
    ['rgba(20,184,166,0.20)', -1900, -700, 900, 1600],
  ];
  for (const [color, x, y, z, s] of nebulaColors) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(color, 'rgba(0,0,0,0)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sprite.position.set(x, y, z);
    sprite.scale.set(s, s * 0.72, 1);
    scene.add(sprite);
  }
  // Sun with layered glow.
  const sun = new THREE.Group();
  const sunCore = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff7dd }));
  sun.add(sunCore);
  for (const [s, opacity] of [[560, 0.95], [1150, 0.5]]) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,244,200,1)', 'rgba(251,191,36,0.55)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
    glow.scale.set(s, s, 1);
    sun.add(glow);
  }
  sun.position.set(-1500, 900, -1950);
  scene.add(sun);
  // Moon with craters.
  const moonTex = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#b8bcc4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 21) * w, y = hash2(i, 23) * h, r = 2 + hash2(i, 29) * 16;
      g.fillStyle = hash2(i, 31) > 0.5 ? 'rgba(90,95,108,0.5)' : 'rgba(215,220,228,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(130, 32, 24),
    new THREE.MeshStandardMaterial({ map: moonTex, bumpMap: moonTex, bumpScale: 2.2, roughness: 1, metalness: 0 }));
  moon.position.set(1250, 520, -1500);
  scene.add(moon);
  // The planet below, with atmosphere shell.
  const planetBump = canvasTexture(512, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const cont = fbm(x / w * 6 + 7.3, y / h * 3 + 2.9, 5);
      const v = cont < 0.47 ? 70 : 120 + cont * 150;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  planetBump.colorSpace = THREE.NoColorSpace;
  const planetTex = planetTexture();
  const planet = new THREE.Mesh(new THREE.SphereGeometry(560, 64, 44),
    new THREE.MeshStandardMaterial({ map: planetTex, bumpMap: planetBump, bumpScale: 4,
      emissive: 0xffffff, emissiveMap: planetTex, emissiveIntensity: 0.52,
      roughness: 0.62, metalness: 0.08, envMapIntensity: 0.5 }));
  planet.position.set(-140, -880, -420);
  scene.add(planet);
  // Separate cloud shell drifting over the surface.
  const cloudShellTex = canvasTexture(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = hash2(i, 233) * w, y = hash2(i, 239) * h;
      const rw = 26 + hash2(i, 241) * 110;
      const grad = g.createRadialGradient(x, y, 2, x, y, rw);
      grad.addColorStop(0, 'rgba(255,255,255,0.5)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(x, y, rw, rw * 0.3, hash2(i, 251) * 0.7 - 0.35, 0, Math.PI * 2); g.fill();
    }
  });
  const cloudShell = new THREE.Mesh(new THREE.SphereGeometry(572, 48, 32),
    new THREE.MeshStandardMaterial({ map: cloudShellTex, transparent: true, opacity: 0.75, depthWrite: false, roughness: 1 }));
  cloudShell.position.copy(planet.position);
  scene.add(cloudShell);
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(585, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.BackSide,
      vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vN; void main(){
        float intensity = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 2.4);
        gl_FragColor = vec4(0.3, 0.62, 1.0, 1.0) * intensity * 1.5; }`,
    }));
  atmosphere.position.copy(planet.position);
  scene.add(atmosphere);
  // Asteroid belt with LOD: near rocks use a noise-displaced detailed mesh,
  // far rocks a plain low-poly impostor. updateAsteroidLod() reassigns
  // instances by distance a few times a second (see render loop).
  const rockMat = new THREE.MeshStandardMaterial({ map: textures().rock, roughness: 0.95, metalness: 0.12, flatShading: true, envMapIntensity: 0.35 });
  const detailGeo = new THREE.IcosahedronGeometry(1, 2);
  {
    const pos = detailGeo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = fbm(v.x * 1.6 + 4.2, (v.y + v.z) * 1.6 + 8.1, 3);
      v.multiplyScalar(0.78 + n * 0.5);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    detailGeo.computeVertexNormals();
  }
  const rocksNear = new THREE.InstancedMesh(detailGeo, rockMat, sim.asteroids.length);
  const rocksFar = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, sim.asteroids.length);
  for (const mesh of [rocksNear, rocksFar]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color();
    sim.asteroids.forEach((rock, i) => {
      const t = 0.72 + hash2(i, 257) * 0.5;
      c.setRGB(t, t * (0.92 + hash2(i, 263) * 0.12), t * 0.88);
      mesh.setColorAt(i, c);
    });
    scene.add(mesh);
  }
  // Descent gate.
  const gate = buildGate(0x22d3ee);
  gate.position.set(WORLD.descentGate.x, WORLD.descentGate.y, WORLD.descentGate.z);
  scene.add(gate);
  scene.userData = { planet, cloudShell, moon, gate, rocksNear, rocksFar };
  return scene;
}

function buildGate(color) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(38, 2.2, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.3, emissive: color, emissiveIntensity: 0.35 }));
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(32, 0.9, 8, 48),
    new THREE.MeshBasicMaterial({ color }));
  g.add(inner);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(31, 40),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  g.add(disc);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const light = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8),
      new THREE.MeshBasicMaterial({ color }));
    light.position.set(Math.cos(a) * 38, Math.sin(a) * 38, 0);
    g.add(light);
  }
  const gateLight = new THREE.PointLight(color, 2600, 320, 1.8);
  g.add(gateLight);
  g.userData = { ring, inner, disc };
  return g;
}

// ------------------------------------------------------------ planet ----
function buildPlanetScene(env) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9fc3e8, 1250, 3400);
  if (env) scene.environment = env;
  const tex = textures();
  // Sky shader dome with sun disc + halo (gfx.js).
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3400, 32, 20), skyMaterial());
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x3f6034, 0.75));
  // Sun with real-time shadows; the shadow camera is a tight box that
  // follows the player (updated in render), so resolution stays crisp
  // where it matters and nothing far away pays for it.
  const sunLight = new THREE.DirectionalLight(0xfff3da, 2.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -420; sunLight.shadow.camera.right = 420;
  sunLight.shadow.camera.top = 420; sunLight.shadow.camera.bottom = -420;
  sunLight.shadow.camera.near = 100; sunLight.shadow.camera.far = 2600;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 2.4;
  scene.add(sunLight, sunLight.target);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,250,220,1)', 'rgba(253,224,71,0.5)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sunSprite.scale.set(620, 620, 1);
  sunSprite.position.copy(sunDirection).multiplyScalar(3000);
  scene.add(sunSprite);
  // Moon in the daytime sky.
  const moon = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xe8edf4, fog: false, transparent: true, opacity: 0.85 }));
  moon.position.set(1900, 1250, -2100);
  scene.add(moon);

  // Terrain: biome vertex colors blended by slope/height, a mipmapped
  // detail texture for close-up grain (far away the GPU picks a tiny mip,
  // so no shimmer), bump from the same detail, and baked ambient occlusion
  // in the vertex colors (valleys and cliff bases are pre-darkened —
  // precomputed lighting, zero per-frame cost).
  const size = WORLD.planetSize, seg = 220;
  const terrainGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const rockCol = [0.36, 0.33, 0.34], wetSand = [0.62, 0.52, 0.36];
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), z = posAttr.getZ(i);
    const h = terrainHeight(x, z);
    posAttr.setY(i, h);
    const biome = biomeAt(x, z, h);
    let [r, g, b] = biome.color;
    const hx = terrainHeight(x + 16, z), hz = terrainHeight(x, z + 16);
    const slope = Math.min(1, (Math.abs(hx - h) + Math.abs(hz - h)) / 22);
    // Steep ground becomes exposed rock whatever the biome says.
    const rockMix = Math.max(0, slope - 0.32) * 1.5;
    r += (rockCol[0] - r) * rockMix; g += (rockCol[1] - g) * rockMix; b += (rockCol[2] - b) * rockMix;
    // Wet sand band at the waterline.
    if (h > 0.2 && h < 1.9) {
      const t = 1 - Math.abs(h - 1.0) / 0.9;
      r += (wetSand[0] - r) * t * 0.7; g += (wetSand[1] - g) * t * 0.7; b += (wetSand[2] - b) * t * 0.7;
    }
    // Baked AO: compare against the neighborhood average height; hollows
    // and valley floors get less sky light.
    const avg = (terrainHeight(x + 42, z) + terrainHeight(x - 42, z)
      + terrainHeight(x, z + 42) + terrainHeight(x, z - 42)) / 4;
    const ao = Math.max(0.62, Math.min(1.06, 1 + (h - avg) * 0.012));
    // Large-scale tonal variation so biomes don't read as flat paint.
    const tone = 0.9 + fbm(x / size * 16 + 3.3, z / size * 16 + 9.1, 3) * 0.22;
    const shade = ao * tone * (1 - slope * 0.18);
    colors[i * 3] = r * shade;
    colors[i * 3 + 1] = g * shade;
    colors[i * 3 + 2] = b * shade;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, map: tex.detail, bumpMap: tex.detail, bumpScale: 0.9,
    roughness: 0.96, metalness: 0.0, envMapIntensity: 0.25 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Ocean + river: animated shader water (waves, fresnel, sun glints,
  // shoreline foam from the baked heightmap).
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(size, size), waterMaterial());
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = 1.0;
  ocean.renderOrder = 2;
  scene.add(ocean);

  // Forests with LOD. Near trees: trunk + two wind-swayed canopy layers
  // with baked AO and per-instance color. Far trees: one-cone impostors.
  // updateTreeLod() reassigns instances by distance a few times a second.
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 2600 && guard++ < 34000) {
    const x = (hash2(guard, 41) - 0.5) * (size - 160);
    const z = (hash2(guard, 43) - 0.5) * (size - 160);
    const h = terrainHeight(x, z);
    if (h < 3 || h > 56) continue;
    const biome = biomeAt(x, z, h).name;
    if (biome !== 'forest' && !(biome === 'grass' && hash2(guard, 47) > 0.7)) continue;
    if (Math.hypot(x - 240, z + 420) < 200) continue; // keep the base clear
    treeSpots.push({ x, y: h, z, s: 0.95 + hash2(guard, 53) * 1.15,
      pine: hash2(guard, 59) > 0.45, rot: hash2(guard, 61) * Math.PI * 2,
      tint: 0.78 + hash2(guard, 269) * 0.45 });
  }
  const trunkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 1 });
  const canopyMat = addWind(new THREE.MeshStandardMaterial({
    map: tex.foliage, vertexColors: true, roughness: 0.95, envMapIntensity: 0.3 }), 0.55, 13);
  const canopy2Mat = addWind(new THREE.MeshStandardMaterial({
    map: tex.foliage, color: 0xbfe3c8, vertexColors: true, roughness: 0.95, envMapIntensity: 0.3 }), 0.7, 9);
  const impostorMat = new THREE.MeshStandardMaterial({
    map: tex.foliage, color: 0x9fc4a8, roughness: 1, flatShading: true });
  const maxTrees = treeSpots.length;
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.5, 0.9, 6.5, 7), trunkMat, maxTrees);
  const canopyMesh = new THREE.InstancedMesh(
    bakeVerticalAO(new THREE.ConeGeometry(4.8, 13, 9), 0.5), canopyMat, maxTrees);
  const canopy2Mesh = new THREE.InstancedMesh(
    bakeVerticalAO(new THREE.ConeGeometry(3.3, 9.5, 9), 0.4), canopy2Mat, maxTrees);
  const impostorMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(5.4, 17, 6), impostorMat, maxTrees);
  for (const mesh of [trunkMesh, canopyMesh, canopy2Mesh, impostorMesh]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color();
    treeSpots.forEach((t, i) => {
      c.setRGB(t.tint * 0.9, t.tint, t.tint * 0.92);
      mesh.setColorAt(i, c);
    });
    scene.add(mesh);
  }
  canopyMesh.castShadow = true;
  canopy2Mesh.castShadow = true;

  // Ground props, distance-culled as one LOD group: bushes, desert cacti,
  // scattered rocks. Only instances near the player are drawn.
  const bushSpots = [], cactusSpots = [], rockSpots = [];
  guard = 0;
  while ((bushSpots.length < 900 || cactusSpots.length < 130 || rockSpots.length < 460) && guard++ < 26000) {
    const x = (hash2(guard, 271) - 0.5) * (size - 120);
    const z = (hash2(guard, 277) - 0.5) * (size - 120);
    const h = terrainHeight(x, z);
    if (h < 2.2) continue;
    const biome = biomeAt(x, z, h).name;
    if ((biome === 'forest' || biome === 'grass') && bushSpots.length < 900 && hash2(guard, 281) > 0.35) {
      bushSpots.push({ x, y: h, z, s: 1.4 + hash2(guard, 283) * 2.4, rot: hash2(guard, 293) * 6.3, tint: 0.75 + hash2(guard, 307) * 0.5 });
    } else if (biome === 'desert' && cactusSpots.length < 130 && hash2(guard, 363) > 0.4) {
      cactusSpots.push({ x, y: h, z, s: 0.8 + hash2(guard, 311) * 0.9, rot: hash2(guard, 313) * 6.3 });
    }
    if (rockSpots.length < 460 && hash2(guard, 317) > 0.55) {
      rockSpots.push({ x, y: h, z, s: 1.6 + hash2(guard, 331) * 6.5, rot: hash2(guard, 337) * 6.3, tint: 0.8 + hash2(guard, 347) * 0.4 });
    }
  }
  const bushMesh = new THREE.InstancedMesh(
    bakeVerticalAO(new THREE.IcosahedronGeometry(1.6, 1), 0.55),
    addWind(new THREE.MeshStandardMaterial({ map: tex.foliage, vertexColors: true, roughness: 1 }), 0.16, 3),
    Math.max(1, bushSpots.length));
  const cactusMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.55, 0.7, 5.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x2e7d46, roughness: 0.85 }), Math.max(1, cactusSpots.length));
  const cactusArmMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.34, 0.4, 2.4, 7),
    cactusMesh.material, Math.max(1, cactusSpots.length));
  const rockMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ map: tex.rock, roughness: 1, flatShading: true }),
    Math.max(1, rockSpots.length));
  for (const mesh of [bushMesh, cactusMesh, cactusArmMesh, rockMesh]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    scene.add(mesh);
  }
  {
    const c = new THREE.Color();
    bushSpots.forEach((t, i) => { c.setRGB(t.tint * 0.85, t.tint, t.tint * 0.85); bushMesh.setColorAt(i, c); });
    rockSpots.forEach((t, i) => { c.setScalar(t.tint); rockMesh.setColorAt(i, c); });
  }
  // Wildflower dots in grassland (one Points draw, distance-faded by size).
  {
    const pts = [];
    guard = 0;
    while (pts.length < 900 && guard++ < 16000) {
      const x = (hash2(guard, 349) - 0.5) * (size - 160);
      const z = (hash2(guard, 353) - 0.5) * (size - 160);
      const h = terrainHeight(x, z);
      if (h < 3 || h > 40 || biomeAt(x, z, h).name !== 'grass') continue;
      pts.push(x, h + 0.9, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const flowers = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffd166, size: 1.7, map: tex.softDot, transparent: true,
      depthWrite: false, opacity: 0.9 }));
    flowers.frustumCulled = false;
    scene.add(flowers);
  }

  // Clouds: billboard impostors in a single instanced draw call.
  const clouds = cloudLayer(170, size);
  scene.add(clouds);

  // Enemy base: hangars, towers, runway near the main turret cluster.
  // Window glow is baked into an emissive texture instead of 20 meshes.
  const base = new THREE.Group();
  const baseY = terrainHeight(240, -420);
  const concrete = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92, envMapIntensity: 0.3 });
  const windowTex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
      g.fillStyle = hash2(r * 7 + i, 359) > 0.3 ? '#fde68a' : '#3a2f16';
      g.fillRect(14 + i * 34, 18 + r * 38, 20, 13);
    }
  });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(95, 95, 2.5, 28), concrete);
  pad.position.set(240, baseY + 1, -420);
  pad.receiveShadow = true;
  base.add(pad);
  const runway = new THREE.Mesh(new THREE.BoxGeometry(34, 1.6, 340),
    new THREE.MeshStandardMaterial({ map: tex.runway, roughness: 0.95 }));
  runway.position.set(60, terrainHeight(60, -380) + 1.2, -380);
  runway.receiveShadow = true;
  base.add(runway);
  const buildings = [
    [330, -350, 46, 20, 30], [160, -510, 38, 26, 34], [380, -480, 30, 34, 26],
    [120, -330, 26, 16, 44], [300, -560, 52, 15, 28],
  ];
  for (const [x, z, w, h, d] of buildings) {
    const gy = terrainHeight(x, z);
    const b = new THREE.Mesh(bakeVerticalAO(new THREE.BoxGeometry(w, h, d), 0.35),
      new THREE.MeshStandardMaterial({ map: tex.darkHull, color: 0xc4cfdd, vertexColors: true,
        metalness: 0.55, roughness: 0.5, emissive: 0xffffff, emissiveMap: windowTex,
        emissiveIntensity: 0.85, envMapIntensity: 0.6 }));
    b.position.set(x, gy + h / 2, z);
    b.castShadow = true; b.receiveShadow = true;
    base.add(b);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, w, 14, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x7d8ea6, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.7 }));
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.position.set(x, gy + h, z);
    roof.castShadow = true;
    base.add(roof);
  }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 52, 12), concrete);
  tower.position.set(420, terrainHeight(420, -380) + 26, -380);
  tower.castShadow = true;
  base.add(tower);
  const towerTop = new THREE.Mesh(new THREE.CylinderGeometry(10, 8, 9, 12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.7, roughness: 0.2, emissive: 0x075985, emissiveIntensity: 0.55, envMapIntensity: 1.2 }));
  towerTop.position.set(420, terrainHeight(420, -380) + 56, -380);
  towerTop.castShadow = true;
  base.add(towerTop);
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,120,120,1)', 'rgba(239,68,68,0.5)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  beacon.scale.set(16, 16, 1);
  beacon.position.set(420, terrainHeight(420, -380) + 64, -380);
  base.add(beacon);
  scene.add(base);

  // Ascent gate high above the far side.
  const gate = buildGate(0xfacc15);
  gate.position.set(WORLD.ascentGate.x, WORLD.ascentGate.y, WORLD.ascentGate.z);
  scene.add(gate);

  scene.userData = { clouds, gate, ocean, beacon, sunLight,
    treeSpots, trunkMesh, canopyMesh, canopy2Mesh, impostorMesh,
    bushSpots, bushMesh, cactusSpots, cactusMesh, cactusArmMesh, rockSpots, rockMesh };
  return scene;
}

// -------------------------------------------------------------- world ----
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false; // QA reads total draw calls per frame
  // Baked environment probes (precomputed lighting) for PBR reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envSpace = pmrem.fromEquirectangular(envTexture('space')).texture;
  const envPlanet = pmrem.fromEquirectangular(envTexture('planet')).texture;
  const post = createPostFX(renderer);
  let postEnabled = true;
  const camera = new THREE.PerspectiveCamera(68, 1, 0.5, 8000);

  let spaceScene = null, planetScene = null;
  let currentAsteroids = [];
  const ship = buildPlayerShip();
  const enemyMeshes = new Map();
  let camPos = new THREE.Vector3(0, 40, 380);
  let shake = 0;
  let quality = 'auto';
  let pixelRatioCap = 2;

  // Projectile pools.
  const laserPool = [];
  const laserGeo = new THREE.CylinderGeometry(0.32, 0.32, 15, 6);
  const laserMat = new THREE.MeshBasicMaterial({ color: 0x7df9ff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95, depthWrite: false });
  const laserGlowGeo = new THREE.CylinderGeometry(0.85, 0.85, 15, 8);
  const laserGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.28, depthWrite: false });
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(laserGeo, laserMat), new THREE.Mesh(laserGlowGeo, laserGlowMat));
    m.visible = false;
    laserPool.push(m);
  }
  const boltPool = [];
  const boltGeo = new THREE.SphereGeometry(1.15, 8, 8);
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xff5040, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95, depthWrite: false });
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(boltGeo, boltMat);
    m.visible = false;
    boltPool.push(m);
  }
  const missilePool = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 4.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.35 }));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    tip.rotation.x = -Math.PI / 2; tip.position.z = -3;
    g.add(tip);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,220,160,1)', 'rgba(249,115,22,0.6)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flame.scale.set(4.5, 4.5, 1); flame.position.z = 3;
    g.add(flame);
    g.visible = false;
    missilePool.push(g);
  }
  // Particles: two shader Points systems (additive sparks/fire + alpha
  // smoke), ring buffers, per-particle size and fade. One draw call each.
  function makeParticleSystem(max, blending, baseSize) {
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    const size = new Float32Array(max);
    const alpha = new Float32Array(max);
    for (let i = 0; i < max; i++) pos[i * 3 + 1] = -99999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending,
      uniforms: { uMap: { value: textures().softDot }, uScale: { value: baseSize } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uScale; varying vec3 vColor; varying float vAlpha;
        void main(){
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }`,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 8;
    return { points, pos, col, size, alpha, geo,
      vel: new Float32Array(max * 3), life: new Float32Array(max),
      maxLife: new Float32Array(max), grow: new Float32Array(max),
      baseAlpha: new Float32Array(max), cursor: 0, max };
  }
  const sparks = makeParticleSystem(1800, THREE.AdditiveBlending, 320);
  const particles = sparks.points;
  const smokeSys = makeParticleSystem(520, THREE.NormalBlending, 520);
  const smoke = smokeSys.points;
  smoke.renderOrder = 7;

  function emit(sys, x, y, z, count, speed, colorA, colorB, life, size, alpha, grow = 0, rise = 0) {
    for (let n = 0; n < count; n++) {
      const i = sys.cursor;
      sys.cursor = (sys.cursor + 1) % sys.max;
      sys.pos[i * 3] = x; sys.pos[i * 3 + 1] = y; sys.pos[i * 3 + 2] = z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = speed * (0.25 + Math.random() * 0.95);
      sys.vel[i * 3] = sp * Math.sin(phi) * Math.cos(theta);
      sys.vel[i * 3 + 1] = sp * Math.cos(phi) + rise;
      sys.vel[i * 3 + 2] = sp * Math.sin(phi) * Math.sin(theta);
      const mix = Math.random();
      sys.col[i * 3] = colorA[0] + (colorB[0] - colorA[0]) * mix;
      sys.col[i * 3 + 1] = colorA[1] + (colorB[1] - colorA[1]) * mix;
      sys.col[i * 3 + 2] = colorA[2] + (colorB[2] - colorA[2]) * mix;
      sys.life[i] = sys.maxLife[i] = life * (0.5 + Math.random() * 0.8);
      sys.size[i] = size * (0.6 + Math.random() * 0.9);
      sys.alpha[i] = sys.baseAlpha[i] = alpha;
      sys.grow[i] = grow;
    }
  }
  function burst(x, y, z, count, speed, colorA, colorB, life = 0.9) {
    emit(sparks, x, y, z, count, speed, colorA, colorB, life, 2.6, 0.95);
  }
  function stepParticles(sys, dt, drag) {
    for (let i = 0; i < sys.max; i++) {
      if (sys.life[i] <= 0) { sys.alpha[i] = 0; continue; }
      sys.life[i] -= dt;
      const damp = Math.max(0, 1 - dt * drag);
      sys.vel[i * 3] *= damp; sys.vel[i * 3 + 1] *= damp; sys.vel[i * 3 + 2] *= damp;
      sys.pos[i * 3] += sys.vel[i * 3] * dt;
      sys.pos[i * 3 + 1] += sys.vel[i * 3 + 1] * dt;
      sys.pos[i * 3 + 2] += sys.vel[i * 3 + 2] * dt;
      sys.size[i] += sys.grow[i] * dt;
      const t = Math.max(0, sys.life[i] / sys.maxLife[i]);
      sys.alpha[i] = sys.baseAlpha[i] * Math.min(1, t * 2.2);
      if (sys.life[i] <= 0) sys.pos[i * 3 + 1] = -99999;
    }
    sys.geo.attributes.position.needsUpdate = true;
    sys.geo.attributes.aColor.needsUpdate = true;
    sys.geo.attributes.aSize.needsUpdate = true;
    sys.geo.attributes.aAlpha.needsUpdate = true;
  }
  // Explosion flash sprites: quick scale-up + fade, pooled.
  const flashPool = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,240,210,1)', 'rgba(249,115,22,0.65)'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    f.visible = false;
    f.userData = { life: 0, maxScale: 60 };
    flashPool.push(f);
  }
  let flashCursor = 0;
  function flash(x, y, z, scale) {
    const f = flashPool[flashCursor];
    flashCursor = (flashCursor + 1) % flashPool.length;
    f.position.set(x, y, z);
    f.userData.life = 0.32;
    f.userData.maxScale = scale;
    f.visible = true;
  }

  function ensureScenes(sim) {
    currentAsteroids = sim.asteroids;
    if (!spaceScene) {
      spaceScene = buildSpaceScene(sim, envSpace);
      spaceScene.add(ship, particles, smoke, ...laserPool, ...boltPool, ...missilePool, ...flashPool);
      updateAsteroidLod(sim.player);
    }
    if (!planetScene) {
      planetScene = buildPlanetScene(envPlanet);
      applyQualityToPlanet();
      updatePlanetLod(sim.player);
    }
  }

  function attachTo(scene) {
    if (ship.parent !== scene) {
      scene.add(ship, particles, smoke, ...laserPool, ...boltPool, ...missilePool, ...flashPool);
      for (const mesh of enemyMeshes.values()) scene.add(mesh);
    }
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, pixelRatioCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.resize(Math.floor(w * dpr), Math.floor(h * dpr));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function applyQualityToPlanet() {
    if (!planetScene) return;
    const u = planetScene.userData;
    u.clouds.visible = quality !== 'low';
    u.sunLight.castShadow = quality !== 'low';
    u.sunLight.shadow.mapSize.set(quality === 'high' ? 2048 : 1536, quality === 'high' ? 2048 : 1536);
    if (u.sunLight.shadow.map) { u.sunLight.shadow.map.dispose(); u.sunLight.shadow.map = null; }
  }
  function setQuality(q) {
    quality = q;
    pixelRatioCap = q === 'low' ? 1.25 : q === 'high' ? 2.5 : 2;
    postEnabled = q !== 'low'; // Low: no bloom pass, no shadows, fewer props
    resize();
    applyQualityToPlanet();
    lodTimer = 0; // force LOD refresh at the new density
  }


  // --- LOD assignment -----------------------------------------------------
  // Professionals don't draw detail nobody can see: near objects get the
  // full mesh, far ones a cheap impostor, and tiny props are culled.
  // Reassignment runs a few times a second, not per frame.
  let lodTimer = 0;
  const density = () => (quality === 'low' ? 0.45 : 1);
  function updateAsteroidLod(player) {
    if (!spaceScene) return;
    const u = spaceScene.userData;
    let near = 0, far = 0;
    // Instance colors were set per asteroid index; after reassignment the
    // color slot follows the slot, which is fine (tints are interchangeable).
    for (let i = 0; i < currentAsteroids.length; i++) {
      const rock = currentAsteroids[i];
      const d = Math.hypot(rock.x - player.x, rock.y - player.y, rock.z - player.z);
      const level = lodLevel(d, LOD.asteroidNear, LOD.asteroidFar);
      tmpA.set(rock.x, rock.y, rock.z);
      tmpQ.setFromEuler(tmpE.set(rock.phase, rock.phase * 1.7, rock.phase * 0.6));
      tmpB.set(rock.r, rock.r * (0.72 + hash2(i, 5) * 0.55), rock.r);
      tmpM.compose(tmpA, tmpQ, tmpB);
      if (level === 0) u.rocksNear.setMatrixAt(near++, tmpM);
      else u.rocksFar.setMatrixAt(far++, tmpM);
    }
    u.rocksNear.count = near;
    u.rocksFar.count = far;
    u.rocksNear.instanceMatrix.needsUpdate = true;
    u.rocksFar.instanceMatrix.needsUpdate = true;
  }
  function placeInstances(mesh, spots, player, near, far, place) {
    let n = 0;
    const limit = Math.floor(spots.length * density());
    for (let i = 0; i < limit; i++) {
      const t = spots[i];
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      if (lodLevel(d, near, far) === 2) continue; // culled: too far to matter
      place(t, n++);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    return n;
  }
  function updatePlanetLod(player) {
    if (!planetScene) return;
    const u = planetScene.userData;
    // Trees: detailed (trunk + 2 canopies) near, cone impostor far.
    let near = 0, far = 0;
    const limit = Math.floor(u.treeSpots.length * density());
    for (let i = 0; i < limit; i++) {
      const t = u.treeSpots[i];
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      const level = lodLevel(d, LOD.treeNear, LOD.treeFar);
      tmpQ.setFromEuler(tmpE.set(0, t.rot, 0));
      if (level === 0) {
        tmpA.set(t.x, t.y + 3.2 * t.s, t.z); tmpB.set(t.s, t.s, t.s);
        tmpM.compose(tmpA, tmpQ, tmpB); u.trunkMesh.setMatrixAt(near, tmpM);
        tmpA.set(t.x, t.y + (t.pine ? 11.5 : 10) * t.s, t.z);
        tmpB.set(t.s, t.s * (t.pine ? 1.3 : 0.82), t.s);
        tmpM.compose(tmpA, tmpQ, tmpB); u.canopyMesh.setMatrixAt(near, tmpM);
        tmpA.set(t.x, t.y + (t.pine ? 17.5 : 13.5) * t.s, t.z);
        tmpB.set(t.s, t.s, t.s);
        tmpM.compose(tmpA, tmpQ, tmpB); u.canopy2Mesh.setMatrixAt(near, tmpM);
        near++;
      } else {
        tmpA.set(t.x, t.y + 8.5 * t.s, t.z);
        tmpB.set(t.s, t.s * 1.15, t.s);
        tmpM.compose(tmpA, tmpQ, tmpB); u.impostorMesh.setMatrixAt(far, tmpM);
        far++;
      }
    }
    u.trunkMesh.count = u.canopyMesh.count = u.canopy2Mesh.count = near;
    u.impostorMesh.count = far;
    for (const m of [u.trunkMesh, u.canopyMesh, u.canopy2Mesh, u.impostorMesh]) {
      m.instanceMatrix.needsUpdate = true;
    }
    // Props: culled beyond propFar.
    placeInstances(u.bushMesh, u.bushSpots, player, LOD.propNear, LOD.propFar, (t, i) => {
      tmpQ.setFromEuler(tmpE.set(0, t.rot, 0));
      tmpA.set(t.x, t.y + t.s * 0.8, t.z); tmpB.set(t.s, t.s * 0.75, t.s);
      tmpM.compose(tmpA, tmpQ, tmpB); u.bushMesh.setMatrixAt(i, tmpM);
    });
    placeInstances(u.rockMesh, u.rockSpots, player, LOD.propNear, LOD.propFar + 500, (t, i) => {
      tmpQ.setFromEuler(tmpE.set(t.rot, t.rot * 1.7, 0));
      tmpA.set(t.x, t.y + t.s * 0.3, t.z); tmpB.set(t.s, t.s * 0.8, t.s);
      tmpM.compose(tmpA, tmpQ, tmpB); u.rockMesh.setMatrixAt(i, tmpM);
    });
    let cacti = 0;
    const cLimit = Math.floor(u.cactusSpots.length * density());
    for (let i = 0; i < cLimit; i++) {
      const t = u.cactusSpots[i];
      if (lodLevel(Math.hypot(t.x - player.x, t.z - player.z), LOD.propNear, LOD.propFar) === 2) continue;
      tmpQ.setFromEuler(tmpE.set(0, t.rot, 0));
      tmpA.set(t.x, t.y + 2.6 * t.s, t.z); tmpB.set(t.s, t.s, t.s);
      tmpM.compose(tmpA, tmpQ, tmpB); u.cactusMesh.setMatrixAt(cacti, tmpM);
      tmpA.set(t.x + Math.cos(t.rot) * 0.95 * t.s, t.y + 3.1 * t.s, t.z - Math.sin(t.rot) * 0.95 * t.s);
      tmpQ.setFromEuler(tmpE.set(0, t.rot, -0.5));
      tmpM.compose(tmpA, tmpQ, tmpB); u.cactusArmMesh.setMatrixAt(cacti, tmpM);
      cacti++;
    }
    u.cactusMesh.count = u.cactusArmMesh.count = cacti;
    u.cactusMesh.instanceMatrix.needsUpdate = true;
    u.cactusArmMesh.instanceMatrix.needsUpdate = true;
  }

  const builders = { drone: buildDrone, fighter: buildFighter, turret: buildTurret, boss: buildBoss };

  function syncEnemies(sim, scene, dt) {
    const seen = new Set();
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let mesh = enemyMeshes.get(e.id);
      if (!mesh) {
        mesh = builders[e.kind]();
        enemyMeshes.set(e.id, mesh);
        scene.add(mesh);
      }
      mesh.position.set(e.x, e.y, e.z);
      if (e.kind === 'turret') {
        mesh.userData.head.rotation.y = e.yaw;
      } else {
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = e.yaw;
        mesh.rotation.x = -e.pitch;
        if (e.kind === 'drone') {
          mesh.userData.ring.rotation.z += dt * 2.2;
          mesh.userData.core.rotation.y += dt * 1.4;
        }
        if (e.kind === 'boss') {
          mesh.userData.core.scale.setScalar(1 + Math.sin(sim.time * 3.2) * 0.14);
          mesh.userData.shield.material.opacity =
            e.hp > e.maxHp * 0.45 ? 0.045 + Math.sin(sim.time * 2) * 0.018 : 0.0;
        }
      }
      const mat = mesh.userData.bodyMat;
      if (mat) mat.emissive.setRGB(e.flash * 0.9, e.flash * 0.25, e.flash * 0.15);
    }
    for (const [id, mesh] of enemyMeshes) {
      if (!seen.has(id)) {
        mesh.parent?.remove(mesh);
        enemyMeshes.delete(id);
      }
    }
  }

  function syncPool(pool, items, orient) {
    for (let i = 0; i < pool.length; i++) {
      const mesh = pool[i];
      const item = items[i];
      if (!item) { mesh.visible = false; continue; }
      mesh.visible = true;
      mesh.position.set(item.x, item.y, item.z);
      if (orient) {
        tmpA.set(item.vx, item.vy, item.vz).normalize();
        mesh.quaternion.setFromUnitVectors(UP, tmpA);
        if (mesh.isGroup) mesh.rotateX(-Math.PI / 2);
      }
    }
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'explosion') {
        // Fire core, white-hot sparks, slow smoke and a flash sprite.
        emit(sparks, ev.x, ev.y, ev.z, ev.big ? 170 : 65, ev.big ? 80 : 52,
          [1, 0.8, 0.35], [1, 0.22, 0.05], ev.big ? 1.5 : 0.95, ev.big ? 5.2 : 3.6, 0.95, 3.5);
        emit(sparks, ev.x, ev.y, ev.z, ev.big ? 70 : 28, ev.big ? 130 : 85,
          [1, 0.97, 0.9], [1, 0.6, 0.2], 0.65, 1.5, 1);
        emit(smokeSys, ev.x, ev.y, ev.z, ev.big ? 42 : 18, ev.big ? 26 : 17,
          [0.32, 0.3, 0.3], [0.12, 0.11, 0.12], ev.big ? 2.6 : 1.7, ev.big ? 9 : 6, 0.42, 14, 5);
        flash(ev.x, ev.y, ev.z, ev.big ? 190 : 85);
        if (ev.big) shake = Math.max(shake, 0.5);
      } else if (ev.type === 'hit') {
        burst(ev.x, ev.y, ev.z, 8, 32, [1, 0.9, 0.5], [1, 0.5, 0.15], 0.4);
      } else if (ev.type === 'playerHit' || ev.type === 'crash') {
        shake = Math.max(shake, 0.65);
      }
    }
  }

  // Menu backdrop: slow orbit around the ship in the space sector.
  function renderMenu(sim, t) {
    ensureScenes(sim);
    gfxTime.value = t;
    renderer.info.reset();
    attachTo(spaceScene);
    const p = { x: 0, y: 150, z: 60 };
    ship.position.set(p.x, p.y, p.z);
    ship.rotation.set(Math.sin(t * 0.4) * 0.06, Math.sin(t * 0.22) * 0.5, Math.sin(t * 0.3) * 0.08);
    animateShipFx(sim, t, 0.35);
    spaceScene.userData.planet.rotation.y = t * 0.004;
    spaceScene.userData.cloudShell.rotation.y = t * 0.0055;
    spaceScene.userData.gate.userData.inner.rotation.z = t * 0.5;
    const a = t * 0.16;
    camera.position.set(p.x + Math.sin(a) * 40, p.y + 15 + Math.sin(t * 0.3) * 4, p.z + Math.cos(a) * 40);
    camera.lookAt(p.x, p.y - 16, p.z - 6);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    if (postEnabled) post.render(spaceScene, camera);
    else renderer.render(spaceScene, camera);
  }

  function animateShipFx(sim, t, throttle) {
    const { trails, navL, navR } = ship.userData;
    const flicker = 0.85 + Math.sin(t * 31) * 0.1 + Math.random() * 0.08;
    for (const { glow, trail } of trails) {
      glow.scale.set(3.1 * throttle * flicker + 1.1, 3.1 * throttle * flicker + 1.1, 1);
      trail.scale.set(0.8, 0.4 + throttle * 0.85, 0.8);
      trail.material.uniforms.uOpacity.value = 0.1 + throttle * 0.34;
    }
    if (ship.userData.engineLight) {
      ship.userData.engineLight.intensity = (50 + throttle * 150) * flicker;
    }
    const blink = (t % 1.4) < 0.16 ? 1 : 0.25;
    navL.material.opacity = blink;
    navR.material.opacity = blink;
  }

  function render(sim, dt, boost) {
    ensureScenes(sim);
    gfxTime.value = sim.time;
    renderer.info.reset();
    lodTimer -= dt;
    if (lodTimer <= 0) {
      lodTimer = 0.45;
      if (sim.zone === 'space') updateAsteroidLod(sim.player);
      else updatePlanetLod(sim.player);
    }
    const scene = sim.zone === 'space' ? spaceScene : planetScene;
    attachTo(scene);
    const p = sim.player;

    ship.visible = sim.over !== 'defeat';
    ship.position.set(p.x, p.y, p.z);
    ship.rotation.order = 'YXZ';
    ship.rotation.y = p.yaw;
    ship.rotation.x = -p.pitch;
    ship.rotation.z = p.roll;
    const throttle = boost ? 1 : 0.55;
    animateShipFx(sim, sim.time, throttle);

    syncEnemies(sim, scene, dt);
    syncPool(laserPool, sim.lasers, true);
    syncPool(boltPool, sim.bolts, false);
    syncPool(missilePool, sim.missiles, true);
    for (const m of sim.missiles) {
      if (Math.random() < 0.85) {
        emit(smokeSys, m.x, m.y, m.z, 2, 2.5, [0.85, 0.87, 0.9], [0.6, 0.62, 0.66], 0.8, 2.2, 0.4, 5);
        emit(sparks, m.x, m.y, m.z, 1, 3, [1, 0.75, 0.35], [1, 0.4, 0.1], 0.3, 2.4, 0.9);
      }
    }

    stepParticles(sparks, dt, 1.5);
    stepParticles(smokeSys, dt, 1.1);
    for (const f of flashPool) {
      if (!f.visible) continue;
      f.userData.life -= dt;
      const t = Math.max(0, f.userData.life / 0.32);
      const sc = f.userData.maxScale * (1.15 - t * 0.75);
      f.scale.set(sc, sc, 1);
      f.material.opacity = t * 0.95;
      if (f.userData.life <= 0) f.visible = false;
    }

    // Ambient animation per zone.
    if (sim.zone === 'space') {
      const u = spaceScene.userData;
      u.planet.rotation.y += dt * 0.004;
      u.cloudShell.rotation.y += dt * 0.0055;
      u.moon.rotation.y += dt * 0.002;
      u.gate.userData.inner.rotation.z += dt * 0.7;
      u.gate.userData.disc.material.opacity = 0.1 + Math.sin(sim.time * 2.4) * 0.05;
      u.gate.visible = sim.phaseIndex === 1 || sim.freeFlight;
    } else {
      const u = planetScene.userData;
      u.gate.userData.inner.rotation.z += dt * 0.7;
      u.gate.visible = sim.phaseIndex === 3 || sim.freeFlight;
      u.beacon.material.opacity = (sim.time % 1.6) < 0.8 ? 1 : 0.15;
      // Shadow camera follows the player (snapped to reduce shimmer).
      const sx = Math.round(p.x / 8) * 8, sz = Math.round(p.z / 8) * 8;
      u.sunLight.position.set(sx + sunDirection.x * 1500, sunDirection.y * 1500, sz + sunDirection.z * 1500);
      u.sunLight.target.position.set(sx, 0, sz);
    }

    // Chase camera: behind and above, smoothed, with boost FOV kick + shake.
    const portrait = camera.aspect < 1;
    const back = portrait ? 47 : 30, up = portrait ? 15 : 10.5;
    tmpA.set(
      p.x + Math.sin(p.yaw) * Math.cos(p.pitch) * back,
      p.y - Math.sin(p.pitch) * back * 0.55 + up,
      p.z + Math.cos(p.yaw) * Math.cos(p.pitch) * back,
    );
    if (sim.zone === 'planet') {
      const floor = Math.max(terrainHeight(tmpA.x, tmpA.z), 0) + 6;
      if (tmpA.y < floor) tmpA.y = floor;
    }
    const blend = Math.min(1, dt * 5.2);
    camPos.lerp(tmpA, blend);
    shake = Math.max(0, shake - dt * 1.7);
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake * 2.4;
      camera.position.y += (Math.random() - 0.5) * shake * 2.4;
    }
    tmpB.set(
      p.x - Math.sin(p.yaw) * Math.cos(p.pitch) * 90,
      p.y + Math.sin(p.pitch) * 90 + 4,
      p.z - Math.cos(p.yaw) * Math.cos(p.pitch) * 90,
    );
    camera.lookAt(tmpB);
    const targetFov = boost ? 76 : 68;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }
    if (postEnabled) post.render(scene, camera);
    else renderer.render(scene, camera);
  }

  function snapCamera(sim) { lodTimer = 0;
    const p = sim.player;
    camPos.set(p.x + Math.sin(p.yaw) * 30, p.y + 10.5, p.z + Math.cos(p.yaw) * 30);
  }

  // Project a world point to screen pixels for HUD markers.
  function project(x, y, z) {
    tmpC.set(x, y, z).project(camera);
    const behind = tmpC.z > 1;
    return {
      x: (tmpC.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmpC.y * 0.5 + 0.5) * window.innerHeight,
      behind,
      offscreen: behind || tmpC.x < -1.05 || tmpC.x > 1.05 || tmpC.y < -1.05 || tmpC.y > 1.05,
      nx: tmpC.x, ny: tmpC.y,
    };
  }

  return { renderer, camera, resize, setQuality, render, renderMenu, handleEvents, snapCamera, project,
    get quality() { return quality; } };
}
