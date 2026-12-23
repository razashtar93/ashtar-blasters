// Simulation: player, enemies, boss, projectiles, pickups, win/lose.
// Uses logic.js for rules and world.js for meshes; reports events to UI
// through callbacks injected by main.js.
import * as THREE from "three";
import { ENEMIES, WEAPONS, DIFFICULTIES, PICKUPS, SANSA_SPRITE, relationName } from "./config.js?v=1.1.0";
import * as L from "./logic.js?v=1.1.0";
import { buildArena, buildCharacter, buildViewmodel, emojiSprite, preloadSprites } from "./world.js?v=1.1.0";
import { input, pollKeyboard } from "./input.js?v=1.1.0";
import { state } from "./state.js?v=1.1.0";
import { sfx, playMusic, stopMusic } from "./audio.js?v=1.1.0";

export function createEngine(canvas, callbacks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 240);
  let scene = null, colliders = [], viewmodel = null, raf = 0, last = 0;
  let g = null; // active game

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();

  function startMission(hero, mission, diffKey, carryScore = 0) {
    const diff = DIFFICULTIES[diffKey];
    scene = new THREE.Scene();
    preloadSprites([mission.bossSprite, SANSA_SPRITE]);
    colliders = buildArena(scene, mission);
    viewmodel = buildViewmodel(hero.color);
    camera.add(viewmodel); scene.add(camera);
    const maxHp = Math.round(hero.hp * diff.playerHp);
    g = {
      hero, mission, diff, diffKey, score: carryScore, kills: 0, wave: -1,
      player: { x: 0, y: 1.7, z: 20, vy: 0, yaw: 0, pitch: 0, hp: maxHp, maxHp,
                shield: hero.shield || 0, weapon: 0, ammo: WEAPONS[0].mag, reloadT: 0,
                fireT: 0, rapidT: 0, hurtT: 0, bobT: 0, reverseT: 0, rescued: false },
      enemies: [], shots: [], enemyShots: [], pickups: [], effects: [],
      boss: null, sansa: null, sansaMeter: 30, over: false, time: 0, bannerT: 0,
    };
    state.game = g;
    playMusic(mission.music);
    callbacks.banner(`🎯 ${mission.place}`, `חסלו את הגלים ואז את ${relationName(hero, mission)}!`);
    nextWave();
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    return g;
  }

  function spawnEnemy(kind, x, z) {
    const def = ENEMIES[kind];
    const mesh = buildCharacter(kind, def.color);
    mesh.scale.setScalar(def.scale);
    mesh.position.set(x, def.flies ? 2.6 : 0, z);
    scene.add(mesh);
    const hp = L.enemyHpFor(def.hp, g.diff);
    g.enemies.push({ kind, def, mesh, x, z, y: def.flies ? 2.6 : 1.0, hp, maxHp: hp,
                     cooldown: 1 + Math.random(), age: 0, seed: Math.random() * 10, flashT: 0, pounceT: 0 });
  }
  function nextWave() {
    g.wave++;
    if (g.wave >= g.mission.waves.length) return spawnBoss();
    const kinds = L.waveComposition(g.mission, g.wave);
    const spots = L.spawnPositions(kinds.length, g.player);
    kinds.forEach((k, i) => spawnEnemy(k, spots[i].x, spots[i].z));
    callbacks.banner(`🌊 גל ${g.wave + 1} מתוך ${g.mission.waves.length}`, "");
    callbacks.hud(g);
  }
  function spawnBoss() {
    const m = g.mission, hp = L.bossHpFor(m, g.diff);
    const mesh = buildCharacter(m.id, m.bossColor, m.bossSprite); // Pixar billboard, primitive fallback
    mesh.scale.setScalar(1.55); mesh.position.set(0, 0, -18); scene.add(mesh);
    g.boss = { kind: m.id, def: { name: m.bossName, speed: 2.5, damage: 14, score: 1000, range: 16, ranged: true },
               mesh, x: 0, z: -18, y: 1.6, hp, maxHp: hp, cooldown: 2, age: 0, seed: 3,
               flashT: 0, attackT: 2.5, phase: 1, charge: null, isBoss: true };
    g.enemies.push(g.boss);
    sfx.boss();
    callbacks.banner(`⚠️ ${relationName(g.hero, m)} הגיע!`, m.bossTitle);
    callbacks.hud(g);
  }
  function dropPickup(x, z) {
    const kinds = Object.keys(PICKUPS);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const mesh = emojiSprite(PICKUPS[kind].icon, 1.1);
    mesh.position.set(x, 1.1, z); scene.add(mesh);
    g.pickups.push({ kind, mesh, x, z, age: 0 });
  }
  function burst(x, y, z, color = 0xfacc15, n = 16) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
        new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.set(x, y, z); scene.add(m);
      g.effects.push({ mesh: m, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 6, vz: (Math.random() - 0.5) * 7, age: 0 });
    }
  }
  function damagePlayer(amount) {
    if (g.over || state.dev.god) return;
    const p = g.player;
    const r = L.applyDamage(p.hp, p.shield, amount * g.diff.enemyDamage, g.hero.noLose);
    p.hp = r.hp; p.shield = r.shield; p.hurtT = 0.45; sfx.hurt();
    callbacks.hud(g);
    if (p.hp <= p.maxHp * 0.25 && !p.rescued && !r.dead) { p.rescued = true; callSansa(true); }
    if (r.dead) endGame(false);
  }
  function callSansa(rescue = false) {
    if (g.sansa || g.over) return;
    if (!rescue && g.sansaMeter < 100) return;
    if (!rescue) g.sansaMeter = 0;
    const mesh = buildCharacter("sansa", undefined, SANSA_SPRITE); mesh.scale.setScalar(1.25);
    mesh.position.set(g.player.x - 14, 3.2, g.player.z); scene.add(mesh);
    g.sansa = { mesh, t: 0, rescue };
    sfx.bark(); setTimeout(() => sfx.bark(), 260);
    callbacks.banner("🐶 סאנסה באה לעזור!", rescue ? "היא הצילה אותך!" : "");
    if (rescue) { g.player.hp = Math.min(g.player.maxHp, g.player.hp + 35); }
  }
  function endGame(won) {
    if (g.over) return;
    g.over = true; stopMusic();
    if (won) { g.score += 500 + Math.round(g.player.hp) * 5; sfx.win(); }
    else sfx.lose();
    callbacks.end(g, won);
  }
  function killEnemy(e, headshot) {
    e.dead = true; g.kills++;
    g.score += e.isBoss ? 1000 : L.scoreForKill(e.def, headshot);
    g.sansaMeter = L.sansaGain(g.sansaMeter, 1);
    burst(e.x, e.y + 0.6, e.z, e.isBoss ? 0xfacc15 : 0x7dd3fc, e.isBoss ? 42 : 18);
    scene.remove(e.mesh); sfx.kill();
    if (!e.isBoss && Math.random() < 0.3) dropPickup(e.x, e.z);
    if (e.isBoss) { g.boss = null; endGame(true); }
    callbacks.hud(g);
  }
  function fire() {
    const p = g.player, w = WEAPONS[p.weapon];
    if (p.reloadT > 0 || p.fireT > 0) return;
    if (p.ammo <= 0) return startReload();
    p.ammo--; p.fireT = g.hero.fireRate * w.rate * (p.rapidT > 0 ? 0.55 : 1);
    sfx[w.id === "scatter" ? "scatter" : w.id === "sniper" ? "sniper" : "shoot"]();
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    for (let i = 0; i < w.pellets; i++) {
      const d = dir.clone();
      d.x += (Math.random() - 0.5) * w.spread * 2; d.y += (Math.random() - 0.5) * w.spread * 2; d.z += (Math.random() - 0.5) * w.spread * 2;
      d.normalize();
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.weapon === 2 ? 0.09 : 0.14, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75 }));
      mesh.position.copy(camera.position).addScaledVector(d, 0.6);
      scene.add(mesh);
      g.shots.push({ mesh, vx: d.x * w.speed, vy: d.y * w.speed, vz: d.z * w.speed,
                     damage: w.damage * g.hero.damage, age: 0 });
    }
    viewmodel.position.z = -0.46; // recoil kick, eases back in frame()
    callbacks.hud(g);
    if (p.ammo === 0) startReload();
  }
  function startReload() {
    const p = g.player;
    if (p.reloadT > 0 || p.ammo === WEAPONS[p.weapon].mag) return;
    p.reloadT = WEAPONS[p.weapon].reload; sfx.reload(); callbacks.hud(g);
  }
  function switchWeapon(i) {
    const p = g.player;
    p.weapon = i === -2 ? (p.weapon + 1) % WEAPONS.length : i;
    p.ammo = WEAPONS[p.weapon].mag; p.reloadT = 0; sfx.reload(); callbacks.hud(g);
  }
  function enemyShoot(e, emoji, speed = 13, damage = null) {
    const mesh = emojiSprite(emoji, 0.85);
    mesh.position.set(e.x, e.y + 0.7, e.z); scene.add(mesh);
    const p = g.player, dx = p.x - e.x, dy = (p.y - 0.2) - (e.y + 0.7), dz = p.z - e.z;
    const m = Math.hypot(dx, dy, dz) || 1;
    g.enemyShots.push({ mesh, vx: dx / m * speed, vy: dy / m * speed + 1.2, vz: dz / m * speed,
                        damage: damage ?? e.def.damage, age: 0 });
  }
  function bossAttack(b) {
    const attacks = g.mission.bossAttacks;
    const kind = attacks[Math.floor(Math.random() * attacks.length)];
    const p = g.player;
    if (kind === "shockwave") { // ground ring: jump over it
      callbacks.banner("🎸 אקורד עוצמה! קפצו!", "");
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.22, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(b.x, 0.35, b.z); scene.add(ring);
      g.effects.push({ mesh: ring, shockwave: true, r: 1, hit: false, age: 0 });
      sfx.boss();
    } else if (kind === "notes") {
      callbacks.banner("🎵 סולו! זהירות מהצללים האדומים", "");
      for (let i = 0; i < 5; i++) {
        const x = p.x + (Math.random() - 0.5) * 10, z = p.z + (Math.random() - 0.5) * 10;
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 28),
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.06, z); scene.add(ring);
        g.effects.push({ mesh: ring, note: true, x, z, age: 0, delay: 0.9 + i * 0.22 });
      }
    } else if (kind === "charge") {
      callbacks.banner("🏍️ הוא מסתער! זוזו הצידה!", "");
      const dx = p.x - b.x, dz = p.z - b.z, m = Math.hypot(dx, dz) || 1;
      b.charge = { vx: dx / m * 17, vz: dz / m * 17, t: 1.15, hit: false };
      sfx.boss();
    } else if (kind === "throw") {
      for (const e of ["🛞", "🪖", "🔧"]) enemyShoot(b, e, 15, 13);
    } else if (kind === "barrage") {
      callbacks.banner("💻 מטח קונסולות!", "");
      ["💻", "🎮", "🕹️", "⌨️", "🎧", "📱"].forEach((e, i) =>
        setTimeout(() => { if (g && !g.over && g.boss) enemyShoot(g.boss, e, 14, 12); }, i * 180));
    } else if (kind === "rules") {
      if (g.diffKey === "small") { callbacks.banner("😜 רז ניסה לשנות את החוקים!", ""); return; }
      g.player.reverseT = 4;
      callbacks.banner("🔄 רז שינה את החוקים! התנועה הפוכה!", "");
    }
  }

  function step(dt) {
    if (!g || g.over) return;
    g.time += dt;
    const p = g.player;
    pollKeyboard();
    if (input.pausePressed) { callbacks.pause(); return; }
    if (input.reloadPressed) startReload();
    if (input.weaponPressed !== -1) switchWeapon(input.weaponPressed);
    if (input.sansaPressed) callSansa(false);

    // Look
    const sens = 0.0023 * state.settings.sensitivity;
    p.yaw -= input.lookDX * sens;
    p.pitch -= input.lookDY * sens * (state.settings.invertY ? -1 : 1);
    p.pitch = L.clamp(p.pitch, -1.35, 1.35);
    // Move (relative to yaw; Raz's rule-change flips it)
    let mx = input.moveX, mz = input.moveZ;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    if (p.reverseT > 0) { mx = -mx; mz = -mz; p.reverseT -= dt; }
    const speed = g.hero.speed * (input.sprint ? 1.45 : 1);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    p.x += (-sin * -mz + cos * mx) * speed * dt;
    p.z += (-cos * -mz - sin * mx) * speed * dt;
    L.collideCircle(p, 0.55, colliders);
    // Jump / gravity
    const groundY = 1.7;
    if (input.jump && p.y <= groundY + 0.01) p.vy = 6.4 * (g.hero.jump || 1);
    p.vy -= 17 * dt; p.y += p.vy * dt;
    if (p.y < groundY) { p.y = groundY; p.vy = 0; }
    if (mag > 0.1 && p.y <= groundY + 0.01) p.bobT += dt * (input.sprint ? 11 : 8);
    if (g.hero.regen) p.hp = Math.min(p.maxHp, p.hp + g.hero.regen * dt);
    if (g.hero.shield) p.shield = Math.min(g.hero.shield, p.shield + 3 * dt);
    p.fireT -= dt; p.rapidT -= dt; p.hurtT -= dt;
    if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { p.ammo = WEAPONS[p.weapon].mag; callbacks.hud(g); } }
    if (input.firing) fire();

    camera.position.set(p.x, p.y + Math.sin(p.bobT) * 0.045, p.z);
    camera.rotation.order = "YXZ"; camera.rotation.y = p.yaw; camera.rotation.x = p.pitch;
    viewmodel.position.z += (-0.55 - viewmodel.position.z) * Math.min(1, dt * 14);
    viewmodel.position.y = -0.26 + Math.sin(p.bobT) * 0.012;

    // Enemies + boss
    for (const e of g.enemies) {
      if (e.dead) continue;
      e.age += dt; e.cooldown -= dt; e.flashT -= dt;
      if (e.isBoss) {
        const phase = L.bossPhase(e.hp, e.maxHp);
        if (phase === 2 && e.phase === 1) {
          e.phase = 2;
          callbacks.banner("🔥 שלב שני! הוא קורא לעזרה!", "");
          const spots = L.spawnPositions(3, p);
          g.mission.summon.concat(g.mission.summon[0]).slice(0, 3)
            .forEach((k, i) => spawnEnemy(k, spots[i].x, spots[i].z));
        }
        e.attackT -= dt * (e.phase === 2 ? 1.45 : 1);
        if (e.attackT <= 0 && !e.charge) { bossAttack(e); e.attackT = 2.6 + Math.random() * 1.4; }
        if (e.charge) {
          e.x += e.charge.vx * dt; e.z += e.charge.vz * dt; e.charge.t -= dt;
          L.collideCircle(e, 0.8, colliders);
          if (!e.charge.hit && L.dist2d(e, p) < 1.7) { e.charge.hit = true; damagePlayer(16); }
          if (e.charge.t <= 0) e.charge = null;
        } else {
          const s = L.aiStep(e, p, dt, g.diff);
          e.x += s.vx * 0.55 * dt; e.z += s.vz * 0.55 * dt;
          L.collideCircle(e, 0.8, colliders);
        }
      } else {
        const s = L.aiStep(e, p, dt, g.diff);
        e.x += s.vx * dt; e.z += s.vz * dt;
        L.collideCircle(e, 0.5, colliders);
        if (s.attack) {
          e.cooldown = e.def.ranged ? 1.9 + Math.random() : 1.0;
          if (e.def.ranged) enemyShoot(e, e.def.projectile || "⭐");
          else if (e.def.pounce && s.distance > 1.2) { e.pounceT = 0.45; }
          else damagePlayer(e.def.damage);
        }
        if (e.pounceT > 0) { e.pounceT -= dt; e.x += (p.x - e.x) * dt * 4; e.z += (p.z - e.z) * dt * 4;
          if (L.dist2d(e, p) < 1.3) { damagePlayer(e.def.damage); e.pounceT = 0; } }
      }
      e.mesh.position.set(e.x, (e.def.flies ? 2.4 + Math.sin(e.age * 3 + e.seed) * 0.35 : 0) +
        (e.kind === "bear" ? Math.abs(Math.sin(e.age * 6 + e.seed)) * 0.22 : 0), e.z);
      e.mesh.lookAt(p.x, e.mesh.position.y, p.z);
      e.mesh.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(e.flashT > 0 ? 0x7f1d1d : 0x000000); });
    }
    g.enemies = g.enemies.filter(e => !e.dead);
    if (!g.boss && g.enemies.length === 0 && !g.over) nextWave();

    // Player shots
    for (const s of g.shots) {
      const from = s.mesh.position.clone();
      s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      s.age += dt;
      for (const e of g.enemies) {
        if (e.dead) continue;
        const center = { x: e.x, y: e.mesh.position.y + (e.isBoss ? 1.7 : 1.05) * e.mesh.scale.y, z: e.z };
        if (L.segmentHitsSphere(from, s.mesh.position, center, e.isBoss ? 1.25 : 0.78)) {
          const headshot = s.mesh.position.y > center.y + 0.45;
          e.hp -= s.damage * (headshot ? 2 : 1); e.flashT = 0.12; s.age = 99;
          sfx.hit(); callbacks.hitMarker(headshot);
          burst(s.mesh.position.x, s.mesh.position.y, s.mesh.position.z, 0xa5f3fc, 5);
          if (e.hp <= 0) killEnemy(e, headshot); else callbacks.hud(g);
          break;
        }
      }
      if (s.mesh.position.y < 0 || s.age > 2.2) { scene.remove(s.mesh); s.done = true; }
    }
    g.shots = g.shots.filter(s => !s.done);
    // Enemy shots
    for (const s of g.enemyShots) {
      s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      s.vy -= 3.2 * dt; s.age += dt;
      if (Math.hypot(s.mesh.position.x - p.x, s.mesh.position.y - (p.y - 0.2), s.mesh.position.z - p.z) < 0.75) {
        damagePlayer(s.damage); s.done = true; scene.remove(s.mesh);
      } else if (s.mesh.position.y < 0 || s.age > 4) { s.done = true; scene.remove(s.mesh); }
    }
    g.enemyShots = g.enemyShots.filter(s => !s.done);
    // Pickups
    for (const pk of g.pickups) {
      pk.age += dt; pk.mesh.position.y = 1.1 + Math.sin(pk.age * 3) * 0.18;
      if (L.dist2d(pk, p) < 1.5) {
        pk.done = true; scene.remove(pk.mesh); sfx.pickup();
        if (pk.kind === "heart") p.hp = Math.min(p.maxHp, p.hp + 30);
        if (pk.kind === "star") g.score += PICKUPS.star.score;
        if (pk.kind === "rapid") p.rapidT = PICKUPS.rapid.seconds;
        if (pk.kind === "shield") p.shield += 40;
        callbacks.banner(`${PICKUPS[pk.kind].icon} ${PICKUPS[pk.kind].label}!`, "");
        callbacks.hud(g);
      }
    }
    g.pickups = g.pickups.filter(pk => !pk.done && pk.age < 25);
    // Effects (bursts, shockwave, falling notes)
    for (const fx of g.effects) {
      fx.age += dt;
      if (fx.shockwave) {
        fx.r += dt * 11; fx.mesh.scale.set(fx.r, fx.r, 1);
        fx.mesh.material.opacity = Math.max(0, 0.9 - fx.r / 34);
        if (!fx.hit && Math.abs(L.dist2d(fx.mesh.position, p) - fx.r) < 0.9 && p.y < 2.15) {
          fx.hit = true; damagePlayer(15);
        }
        if (fx.r > 34) { fx.done = true; scene.remove(fx.mesh); }
      } else if (fx.note) {
        if (fx.age >= fx.delay && !fx.dropped) {
          fx.dropped = true; scene.remove(fx.mesh);
          const note = emojiSprite("🎵", 1.3); note.position.set(fx.x, 7, fx.z); scene.add(note);
          fx.mesh = note;
        } else if (fx.dropped) {
          fx.mesh.position.y -= dt * 13;
          if (fx.mesh.position.y <= 0.5) {
            burst(fx.x, 0.6, fx.z, 0xf97316, 12);
            if (Math.hypot(fx.x - p.x, fx.z - p.z) < 1.6) damagePlayer(14);
            fx.done = true; scene.remove(fx.mesh);
          }
        }
      } else {
        fx.mesh.position.x += fx.vx * dt; fx.mesh.position.y += fx.vy * dt; fx.mesh.position.z += fx.vz * dt;
        fx.vy -= 9 * dt; fx.mesh.material.opacity = Math.max(0, 1 - fx.age * 1.6);
        if (fx.age > 0.65) { fx.done = true; scene.remove(fx.mesh); }
      }
    }
    g.effects = g.effects.filter(fx => !fx.done);
    // Sansa dive: circles through enemies, poofing them
    if (g.sansa) {
      const s = g.sansa; s.t += dt;
      const a = s.t * 2.1;
      s.mesh.position.set(p.x + Math.cos(a) * 9, 2.6 + Math.sin(s.t * 5) * 0.7, p.z + Math.sin(a) * 9);
      s.mesh.lookAt(p.x + Math.cos(a + 0.4) * 9, 2.4, p.z + Math.sin(a + 0.4) * 9);
      for (const e of [...g.enemies]) {
        if (!e.isBoss && Math.hypot(e.x - s.mesh.position.x, e.z - s.mesh.position.z) < 2.1) killEnemy(e, false);
        if (e.isBoss && Math.hypot(e.x - s.mesh.position.x, e.z - s.mesh.position.z) < 2.4 && !s.bossHit) {
          s.bossHit = true; e.hp -= 8; e.flashT = 0.2; callbacks.hud(g);
          if (e.hp <= 0) killEnemy(e, false);
        }
      }
      if (s.t > 4.2) { scene.remove(s.mesh); g.sansa = null; }
    }
    callbacks.hud(g); // cheap DOM writes guarded in ui.js
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (state.screen === "playing") step(dt);
    if (scene) renderer.render(scene, camera);
    callbacks.frameDone?.();
  }
  return {
    startMission, resize,
    devJumpToBoss() { if (g && !g.boss) { g.enemies.forEach(e => scene.remove(e.mesh)); g.enemies = []; g.wave = g.mission.waves.length; spawnBoss(); } },
    devWin() { if (g) endGame(true); },
    devLose() { if (g) endGame(false); },
    devSansa() { if (g) { g.sansaMeter = 100; callbacks.hud(g); } },
    devCallSansa(front = false) {
      if (!g) return;
      g.sansaMeter = 100; callSansa(false);
      // QA screenshots: start her circle at the front-centre point.
      if (front && g.sansa) g.sansa.t = (Math.PI * 1.5) / 2.1;
      callbacks.hud(g);
    },
    devFaceBoss() { if (g?.boss) { g.player.x = g.boss.x; g.player.z = g.boss.z + 9; g.player.yaw = 0; g.player.pitch = 0; } },
    stop() { cancelAnimationFrame(raf); stopMusic(); },
    get game() { return g; },
  };
}
