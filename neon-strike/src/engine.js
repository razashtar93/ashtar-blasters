// Simulation: player controller, enemy AI, projectiles, objectives, boss.
// Rendering lives here too (Three.js) but scene *construction* is world.js
// and all rules constants come from config/logic.
import * as THREE from 'three';
import { PLAYER, WEAPONS, ENEMIES, MISSIONS } from './config.js?v=1.0.1';
import {
  clamp, dist2d, shotDamage, enemyHp, killScore, expandSpawns,
  objectiveDone, channelStep, bossPhase, collideBoxes, clampToArena,
} from './logic.js?v=1.0.1';
import { buildArena, buildEnemyMesh, buildTerminal, buildCell, buildPickup, buildGun } from './world.js?v=1.0.1';
import { input } from './input.js?v=1.0.1';
import { sfx, startMusic, stopMusic } from './audio.js?v=1.0.1';

const rand = (a, b) => a + Math.random() * (b - a);

export function createEngine(canvas, hooks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const camera = new THREE.PerspectiveCamera(74, 1, 0.08, 260);
  const scene = new THREE.Scene();
  const raycaster = new THREE.Raycaster();
  let gun = null;

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 60));
  resize();

  let g = null; // active game state

  function clearScene() {
    while (scene.children.length) scene.remove(scene.children[0]);
    gun = null;
  }

  function start(missionIndex, difficulty, settings) {
    clearScene();
    const mission = MISSIONS[missionIndex];
    scene.background = new THREE.Color(mission.sky);
    scene.fog = new THREE.Fog(mission.sky, mission.fog[0], mission.fog[1]);
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b3a, 1.05));
    const sun = new THREE.DirectionalLight(mission.sun, 2.1);
    sun.position.set(...mission.sunPos);
    scene.add(sun);
    const arena = buildArena(mission);
    scene.add(arena.group);
    scene.add(camera);
    g = {
      mission, missionIndex, difficulty, settings,
      obstacles: arena.obstacles,
      time: 0, over: false,
      player: {
        pos: new THREE.Vector3(0, 0, mission.arena[1] / 2 - 4),
        yaw: 0, pitch: 0, vy: 0, grounded: true, hp: PLAYER.maxHp,
        bobT: 0, recoil: 0, lastHurt: -9,
      },
      weaponIndex: 0,
      ammo: WEAPONS.map((w) => w.mag),
      reserve: WEAPONS.map(() => 999),
      fireT: 0, reloadT: 0, empReadyAt: 0, overchargeUntil: 0,
      enemies: [], bolts: [], tracers: [], sparks: [], pickups: [],
      missiles: [], rings: [],
      objectiveIndex: -1, objective: null, progress: null,
      objectiveMesh: null, cells: [],
      score: 0, kills: 0, shots: 0, hits: 0,
      boss: null, bannerT: 0,
    };
    equip(0);
    startMusic(mission.music);
    hooks.onBanner(mission.name, mission.brief);
    nextObjective();
  }

  function stop() { stopMusic(); g = null; clearScene(); }

  function equip(i) {
    if (!g) return;
    g.weaponIndex = i;
    g.reloadT = 0;
    if (gun) camera.remove(gun);
    gun = buildGun(WEAPONS[i]);
    gun.scale.setScalar(0.72);
    gun.position.set(0.2, -0.19, -0.52);
    camera.add(gun);
  }

  // ---------- objectives ----------
  function nextObjective() {
    const prev = g.objective;
    if (prev) { sfx.objective(); g.score += 250; }
    g.objectiveIndex++;
    if (g.objectiveMesh) { scene.remove(g.objectiveMesh); g.objectiveMesh = null; }
    for (const c of g.cells) scene.remove(c.mesh);
    g.cells = [];
    if (g.objectiveIndex >= g.mission.objectives.length) return endMission(true);
    const obj = g.mission.objectives[g.objectiveIndex];
    g.objective = obj;
    g.progress = { alive: 0, spawned: 0, channel: 0, collected: 0, bossDead: false, guardsSpawned: false };
    hooks.onObjective(obj.text);
    if (g.objectiveIndex > 0) hooks.onBanner('מטרה הושלמה ✓', obj.text);
    if (obj.type === 'clear') spawnWave(obj.spawns);
    if (obj.type === 'collect') {
      spawnWave(obj.spawns);
      for (const [x, z] of obj.cells) {
        const mesh = buildCell(); mesh.position.set(x, 0, z);
        scene.add(mesh); g.cells.push({ mesh, x, z, taken: false });
      }
    }
    if (obj.type === 'activate') {
      g.objectiveMesh = buildTerminal(g.mission.accent);
      g.objectiveMesh.position.set(obj.at[0], 0, obj.at[1]);
      scene.add(g.objectiveMesh);
    }
    if (obj.type === 'boss') {
      const boss = spawnEnemy(obj.enemy, 0, -g.mission.arena[1] / 2 + 7);
      g.boss = boss;
      hooks.onBanner('⚠️ ' + ENEMIES[obj.enemy].name, 'השמידו אותו!');
      sfx.alarm();
    }
  }

  function spawnPoint() {
    const [W, D] = g.mission.arena;
    for (let tries = 0; tries < 12; tries++) {
      const x = rand(-W / 2 + 3, W / 2 - 3);
      const z = rand(-D / 2 + 3, D / 2 - 8);
      if (dist2d(x, z, g.player.pos.x, g.player.pos.z) > 13) return [x, z];
    }
    return [rand(-W / 2 + 3, W / 2 - 3), -D / 2 + 4];
  }

  function spawnWave(spawns) {
    for (const type of expandSpawns(spawns)) {
      const [x, z] = spawnPoint();
      spawnEnemy(type, x, z);
    }
  }

  function spawnEnemy(type, x, z) {
    const cfg = ENEMIES[type];
    const mesh = buildEnemyMesh(type);
    mesh.position.set(x, 0, z);
    scene.add(mesh);
    const e = {
      type, cfg, mesh, hp: enemyHp(type, g.difficulty),
      maxHp: enemyHp(type, g.difficulty),
      fireT: rand(0.8, 1.8), burstLeft: 0, burstT: 0, stun: 0,
      strafe: Math.random() > 0.5 ? 1 : -1, strafeT: rand(1, 2.4),
      meleeT: 0, walkT: rand(0, 6), charge: 0,
      bossT: 2.2, summoned: {}, charging: 0, chargeDir: null, telegraph: 0,
    };
    g.enemies.push(e);
    if (g.progress) { g.progress.alive++; g.progress.spawned++; }
    return e;
  }

  // ---------- combat ----------
  function tracer(from, to, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 0.95 }));
    scene.add(line);
    g.tracers.push({ line, life: 0.07 });
  }

  function sparksAt(pos, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07),
        new THREE.MeshBasicMaterial({ color }));
      m.position.copy(pos);
      scene.add(m);
      g.sparks.push({ mesh: m, life: rand(0.25, 0.55),
        vel: new THREE.Vector3(rand(-3, 3), rand(0.5, 4), rand(-3, 3)) });
    }
  }

  function rayBlocked(origin, dir, maxDist) {
    // Cover boxes block shots (2D ray vs AABB, height checked at entry).
    let best = maxDist;
    for (const b of g.obstacles) {
      let tmin = 0, tmax = best;
      for (const [o, d, lo, hi] of [
        [origin.x, dir.x, b.x - b.hw, b.x + b.hw],
        [origin.z, dir.z, b.z - b.hd, b.z + b.hd],
      ]) {
        if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { tmin = Infinity; break; } }
        else {
          let t1 = (lo - o) / d, t2 = (hi - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) break;
        }
      }
      if (tmin <= tmax && tmin < best) {
        const yAt = origin.y + dir.y * tmin;
        if (yAt >= 0 && yAt <= (b.h ?? 2.2)) best = tmin;
      }
    }
    return best;
  }

  function shoot() {
    const w = WEAPONS[g.weaponIndex];
    if (g.ammo[g.weaponIndex] <= 0) { reload(); return; }
    g.ammo[g.weaponIndex]--;
    g.fireT = w.rate;
    g.player.recoil = Math.min(0.09, g.player.recoil + w.kick);
    g.shots++;
    sfx.shoot(w.sfx);
    const origin = camera.position.clone();
    const muzzle = new THREE.Vector3();
    gun.userData.muzzle.getWorldPosition(muzzle);
    let anyHit = false, anyKill = false, anyHead = false;
    for (let p = 0; p < w.pellets; p++) {
      const dir = new THREE.Vector3(
        rand(-w.spread, w.spread), rand(-w.spread, w.spread), -1)
        .normalize().applyQuaternion(camera.quaternion);
      raycaster.set(origin, dir);
      raycaster.far = 140;
      const meshes = g.enemies.map((e) => e.mesh);
      const hits = raycaster.intersectObjects(meshes, true);
      let end = origin.clone().add(dir.clone().multiplyScalar(90));
      const wallDist = rayBlocked(origin, dir, 90);
      const hit = hits.find((h) => h.distance < wallDist);
      if (hit) {
        end = hit.point;
        const root = hit.object.userData.enemyRoot;
        const enemy = g.enemies.find((e) => e.mesh === root);
        if (enemy) {
          anyHit = true;
          const headshot = hit.point.y > enemy.mesh.position.y + enemy.mesh.userData.headY;
          anyHead = anyHead || headshot;
          const dmg = shotDamage(w, { headshot, overcharge: g.time < g.overchargeUntil });
          if (damageEnemy(enemy, dmg, headshot)) anyKill = true;
        }
      } else if (wallDist < 90) {
        end = origin.clone().add(dir.clone().multiplyScalar(wallDist));
        sparksAt(end, 0xfacc15, 4);
      }
      tracer(muzzle, end, w.color);
    }
    if (anyHit) {
      g.hits++;
      if (anyHead) sfx.headshot(); else sfx.hit();
      hooks.onHitmarker(anyKill, anyHead);
    }
    if (g.ammo[g.weaponIndex] === 0) reload();
  }

  function damageEnemy(e, dmg, headshot) {
    e.hp -= dmg;
    sparksAt(e.mesh.position.clone().setY(e.mesh.userData.headY), 0xffd166, 7);
    if (e.hp > 0) return false;
    // Kill.
    g.kills++;
    g.score += killScore(e.type, g.difficulty, headshot);
    sparksAt(e.mesh.position.clone().setY(1.2), e.cfg.color, 26);
    if (e.type === 'titan') { sfx.explosion(); if (g.progress) g.progress.bossDead = true; }
    else sfx.kill();
    scene.remove(e.mesh);
    g.enemies = g.enemies.filter((x) => x !== e);
    if (g.progress) g.progress.alive = Math.max(0, g.progress.alive - 1);
    if (g.boss === e) g.boss = null;
    maybeDrop(e.mesh.position);
    return true;
  }

  function maybeDrop(pos) {
    if (Math.random() > 0.3) return;
    const kinds = ['health', 'ammo', 'health', 'ammo', 'overcharge'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const mesh = buildPickup(kind);
    mesh.position.set(pos.x, 0, pos.z);
    scene.add(mesh);
    g.pickups.push({ kind, mesh, x: pos.x, z: pos.z, life: 22 });
  }

  function reload() {
    if (!g || g.reloadT > 0) return;
    const w = WEAPONS[g.weaponIndex];
    if (g.ammo[g.weaponIndex] >= w.mag) return;
    g.reloadT = w.reload;
    sfx.reload();
  }

  function emp() {
    if (!g || g.time < g.empReadyAt || g.over) return;
    g.empReadyAt = g.time + PLAYER.empCooldown;
    sfx.emp();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(g.player.pos.x, 0.4, g.player.pos.z);
    scene.add(ring);
    g.rings.push({ mesh: ring, life: 0.55 });
    for (const e of g.enemies) {
      if (dist2d(e.mesh.position.x, e.mesh.position.z, g.player.pos.x, g.player.pos.z) <= PLAYER.empRadius) {
        e.stun = PLAYER.empStun;
        sparksAt(e.mesh.position.clone().setY(1.4), 0x22d3ee, 12);
      }
    }
    for (const b of g.bolts) scene.remove(b.mesh);
    g.bolts = [];
    hooks.onBanner('', '⚡ פעימת EMP!');
  }

  function hurtPlayer(dmg) {
    if (g.over) return;
    g.player.hp -= dmg * g.difficulty.dmgMul;
    g.player.lastHurt = g.time;
    sfx.hurt();
    if (g.player.hp <= 0) { g.player.hp = 0; endMission(false); }
  }

  function endMission(win) {
    if (g.over) return;
    g.over = true;
    stopMusic();
    if (win) { g.score += Math.round(g.player.hp) * 5; sfx.win(); }
    else sfx.lose();
    hooks.onEnd(win, {
      score: g.score, kills: g.kills,
      accuracy: g.shots ? Math.round((g.hits / g.shots) * 100) : 0,
      hpFraction: g.player.hp / PLAYER.maxHp,
      missionIndex: g.missionIndex,
    });
  }

  // ---------- per-frame ----------
  function update(dt) {
    if (!g) { renderer.render(scene, camera); return; }
    if (!g.over) {
      g.time += dt;
      updatePlayer(dt);
      updateEnemies(dt);
      updateProjectiles(dt);
      updateObjective(dt);
      updatePickups(dt);
    }
    updateFx(dt);
    // Camera transform + gun bob/recoil.
    const p = g.player;
    camera.position.set(p.pos.x, p.pos.y + PLAYER.eye, p.pos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = p.yaw;
    camera.rotation.x = p.pitch + p.recoil;
    const targetFov = input.ads ? WEAPONS[g.weaponIndex].zoomFov : 74;
    if (Math.abs(camera.fov - targetFov) > 0.2) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
      camera.updateProjectionMatrix();
    }
    if (gun) {
      const moving = Math.hypot(input.moveX, input.moveZ) > 0.1 && p.grounded;
      p.bobT += dt * (moving ? 9 : 2);
      const adsBlend = input.ads ? 1 : 0;
      gun.position.set(
        0.2 * (1 - adsBlend),
        -0.19 + Math.sin(p.bobT) * (moving ? 0.012 : 0.003) + adsBlend * 0.045,
        -0.52 + p.recoil * 1.6);
      gun.rotation.x = p.recoil * 2.2;
    }
    p.recoil = Math.max(0, p.recoil - dt * 0.35);
    renderer.render(scene, camera);
  }

  function updatePlayer(dt) {
    const p = g.player;
    const sens = 0.0023 * (g.settings?.sensitivity || 1);
    p.yaw -= input.lookDX * sens;
    p.pitch = clamp(p.pitch - input.lookDY * sens, -1.35, 1.35);
    input.lookDX = 0; input.lookDY = 0;

    const speed = PLAYER.speed * (input.sprint && input.moveZ < -0.2 ? PLAYER.sprintMul : 1)
      * (input.ads ? 0.55 : 1);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    // moveZ -1 = forward. Forward vector is (-sin(yaw), -cos(yaw)).
    let vx = (input.moveX * cos - input.moveZ * sin) * speed;
    let vz = (-input.moveX * sin + input.moveZ * cos) * speed;
    // Note: with yaw=0 forward is -Z, right is +X. Verify signs:
    vx = (input.moveX * cos + input.moveZ * sin) * speed;
    vz = (-input.moveX * sin + input.moveZ * cos) * speed;
    let nx = p.pos.x + vx * dt;
    let nz = p.pos.z + vz * dt;
    [nx, nz] = collideBoxes(nx, nz, PLAYER.radius, g.obstacles);
    [nx, nz] = clampToArena(nx, nz, g.mission.arena, PLAYER.radius);
    p.pos.x = nx; p.pos.z = nz;

    if (!p.grounded || p.pos.y > 0) {
      p.vy -= PLAYER.gravity * dt;
      p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) { p.pos.y = 0; p.vy = 0; p.grounded = true; }
    }
    // Slow health regen after 5s without damage (CoD-style), capped at 60
    // so health pickups still matter.
    if (g.time - p.lastHurt > 5 && p.hp > 0 && p.hp < 60) {
      p.hp = Math.min(60, p.hp + dt * 7);
    }
    // Firing / reload timers.
    g.fireT -= dt;
    if (g.reloadT > 0) {
      g.reloadT -= dt;
      if (g.reloadT <= 0) g.ammo[g.weaponIndex] = WEAPONS[g.weaponIndex].mag;
    }
    const w = WEAPONS[g.weaponIndex];
    if (input.firing && g.fireT <= 0 && g.reloadT <= 0) {
      shoot();
      if (!w.auto) input.firing = false;
    }
  }

  function enemyShoot(e, spread = 0.05) {
    const from = e.mesh.position.clone();
    from.y = e.type === 'titan' ? 3.4 : e.type === 'scout' ? e.cfg.hover : 1.5;
    const target = g.player.pos.clone();
    target.y += PLAYER.eye - 0.25;
    // Lead the player slightly so strafing matters but standing still hurts.
    const dist = from.distanceTo(target);
    const dir = target.sub(from).normalize();
    dir.x += rand(-spread, spread); dir.y += rand(-spread, spread) * 0.6; dir.z += rand(-spread, spread);
    dir.normalize();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(e.type === 'titan' ? 0.22 : 0.13, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3860 }));
    mesh.position.copy(from);
    scene.add(mesh);
    g.bolts.push({ mesh, vel: dir.multiplyScalar(e.cfg.boltSpeed), damage: e.cfg.boltDamage, life: 4 });
    sfx.enemyShoot();
    return dist;
  }

  function updateEnemies(dt) {
    const p = g.player;
    for (const e of [...g.enemies]) {
      const pos = e.mesh.position;
      const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z;
      const dist = Math.hypot(dx, dz);
      e.mesh.rotation.y = Math.atan2(dx, dz);
      if (e.stun > 0) {
        e.stun -= dt;
        e.mesh.rotation.z = Math.sin(g.time * 22) * 0.08;
        continue;
      }
      e.mesh.rotation.z = 0;
      e.walkT += dt * (e.type === 'rusher' ? 13 : 6);
      const legL = e.mesh.getObjectByName('legL');
      const legR = e.mesh.getObjectByName('legR');
      if (legL && legR) {
        legL.rotation.x = Math.sin(e.walkT) * 0.55;
        legR.rotation.x = -Math.sin(e.walkT) * 0.55;
      }
      for (const r of e.mesh.children) if (r.name === 'rotor') r.rotation.y += dt * 28;
      if (e.type === 'scout') pos.y = Math.sin(g.time * 2.4 + e.walkT) * 0.16;

      // Movement by type.
      let mx = 0, mz = 0;
      const ux = dist > 0.01 ? dx / dist : 0, uz = dist > 0.01 ? dz / dist : 0;
      if (e.type === 'scout') {
        e.strafeT -= dt;
        if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1.1, 2.4); }
        const want = dist > 15 ? 1 : dist < 8 ? -0.7 : 0;
        mx = ux * want + -uz * e.strafe * 0.85;
        mz = uz * want + ux * e.strafe * 0.85;
      } else if (e.type === 'rusher') {
        if (dist > e.cfg.meleeRange) { mx = ux; mz = uz; }
        e.meleeT -= dt;
        if (dist <= e.cfg.meleeRange + 0.3 && e.meleeT <= 0) {
          e.meleeT = 0.85;
          hurtPlayer(e.cfg.melee);
          hooks.onBanner('', '💢 פגיעת מגע!');
        }
      } else if (e.type === 'sentinel' || e.type === 'titan') {
        const want = e.type === 'titan' ? 13 : 12;
        if (dist > want + 3) { mx = ux; mz = uz; }
        else if (dist < want - 4) { mx = -ux * 0.6; mz = -uz * 0.6; }
      }
      // Boss charge overrides normal movement.
      if (e.type === 'titan') updateBoss(e, dt, dist, ux, uz);
      if (e.charging > 0) {
        e.charging -= dt;
        mx = e.chargeDir.x * 4.2; mz = e.chargeDir.z * 4.2;
        if (dist < 3.2 && !e.chargeHit) { e.chargeHit = true; hurtPlayer(24); }
      }
      const len = Math.hypot(mx, mz);
      if (len > 0.01) {
        let nx = pos.x + (mx / Math.max(1, len)) * e.cfg.speed * dt * (e.charging > 0 ? 2.6 : 1);
        let nz = pos.z + (mz / Math.max(1, len)) * e.cfg.speed * dt * (e.charging > 0 ? 2.6 : 1);
        [nx, nz] = collideBoxes(nx, nz, e.cfg.radius, g.obstacles);
        [nx, nz] = clampToArena(nx, nz, g.mission.arena, e.cfg.radius);
        pos.x = nx; pos.z = nz;
      }
      // Separation so enemies do not stack into one blob.
      for (const other of g.enemies) {
        if (other === e) continue;
        const sx = pos.x - other.mesh.position.x;
        const sz = pos.z - other.mesh.position.z;
        const sd = Math.hypot(sx, sz);
        const min = e.cfg.radius + other.cfg.radius + 0.25;
        if (sd > 0.01 && sd < min) {
          pos.x += (sx / sd) * (min - sd) * 0.5;
          pos.z += (sz / sd) * (min - sd) * 0.5;
        }
      }

      // Firing.
      if (e.type === 'rusher' || e.type === 'titan') continue;
      if (e.burstLeft > 0) {
        e.burstT -= dt;
        if (e.burstT <= 0) { e.burstT = 0.16; e.burstLeft--; enemyShoot(e); }
        continue;
      }
      e.fireT -= dt;
      if (e.type === 'turret') {
        const head = e.mesh.getObjectByName('head');
        if (head) head.rotation.y = Math.atan2(dx, dz) - e.mesh.rotation.y;
        const charging = e.fireT < e.cfg.chargeTime;
        if (e.mesh.userData.eye) {
          const s = charging ? 1 + (1 - e.fireT / e.cfg.chargeTime) * 1.8 : 1;
          e.mesh.userData.eye.scale.setScalar(s);
        }
        if (charging && Math.random() < dt * 6) sfx.alarm();
      }
      if (e.fireT <= 0 && dist < 42) {
        e.fireT = rand(e.cfg.fireEvery[0], e.cfg.fireEvery[1]);
        if (e.cfg.burst) { e.burstLeft = e.cfg.burst - 1; e.burstT = 0.16; }
        enemyShoot(e, e.type === 'turret' ? 0.012 : 0.05);
      }
    }
  }

  function updateBoss(e, dt, dist, ux, uz) {
    const frac = e.hp / e.maxHp;
    const phase = bossPhase(frac);
    // Summon scouts once per phase change below full.
    for (const ph of [2, 3]) {
      if (phase >= ph && !e.summoned[ph]) {
        e.summoned[ph] = true;
        hooks.onBanner('הטיטאן מזמן רחפנים!', '');
        for (let i = 0; i < 3; i++) {
          const [x, z] = spawnPoint();
          spawnEnemy('scout', x, z);
        }
      }
    }
    if (e.telegraph > 0) {
      e.telegraph -= dt;
      e.mesh.rotation.z = Math.sin(g.time * 30) * 0.03;
      if (e.telegraph <= 0) {
        e.charging = 1.15; e.chargeHit = false;
        e.chargeDir = { x: ux, z: uz };
        sfx.explosion();
      }
      return;
    }
    e.bossT -= dt;
    if (e.bossT > 0 || e.charging > 0) return;
    const roll = Math.random();
    if (phase >= 2 && roll < 0.34) {
      // Missile barrage: red markers, then falling explosives.
      e.bossT = phase === 3 ? 2.6 : 3.4;
      hooks.onBanner('', '🚀 מטח טילים — זוזו!');
      sfx.alarm();
      const n = phase === 3 ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const tx = clamp(g.player.pos.x + rand(-7, 7), -g.mission.arena[0] / 2 + 1, g.mission.arena[0] / 2 - 1);
        const tz = clamp(g.player.pos.z + rand(-7, 7), -g.mission.arena[1] / 2 + 1, g.mission.arena[1] / 2 - 1);
        const marker = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.85, 28),
          new THREE.MeshBasicMaterial({ color: 0xff3860, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(tx, 0.06, tz);
        scene.add(marker);
        const missile = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 10),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        missile.rotation.x = Math.PI;
        missile.position.set(tx, 17, tz);
        scene.add(missile);
        g.missiles.push({ marker, missile, x: tx, z: tz, t: -i * 0.16 });
      }
    } else if (roll < 0.55 && dist > 7) {
      e.bossT = 3.2;
      e.telegraph = 0.75;
      hooks.onBanner('', '🐂 הטיטאן מסתער — התחמקו!');
      sfx.alarm();
    } else {
      e.bossT = phase === 3 ? 1.7 : 2.3;
      for (let i = 0; i < 4; i++) {
        setTimeout(() => { if (g && !g.over && g.enemies.includes(e) && e.stun <= 0) enemyShoot(e, 0.035); }, i * 150);
      }
    }
  }

  function updateProjectiles(dt) {
    const p = g.player;
    for (const b of [...g.bolts]) {
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const bp = b.mesh.position;
      const hitPlayer = dist2d(bp.x, bp.z, p.pos.x, p.pos.z) < 0.62 &&
        bp.y > p.pos.y && bp.y < p.pos.y + PLAYER.eye + 0.25;
      const hitGround = bp.y <= 0.05;
      let hitWall = false;
      for (const o of g.obstacles) {
        if (Math.abs(bp.x - o.x) < o.hw && Math.abs(bp.z - o.z) < o.hd && bp.y < (o.h ?? 2.2)) {
          hitWall = true; break;
        }
      }
      if (hitPlayer) hurtPlayer(b.damage);
      if (hitPlayer || hitGround || hitWall || b.life <= 0) {
        sparksAt(bp, 0xff3860, 5);
        scene.remove(b.mesh);
        g.bolts = g.bolts.filter((x) => x !== b);
      }
    }
    for (const m of [...g.missiles]) {
      m.t += dt;
      if (m.t < 0) continue;
      m.missile.position.y -= dt * 15;
      if (m.missile.position.y <= 0.4) {
        scene.remove(m.marker); scene.remove(m.missile);
        g.missiles = g.missiles.filter((x) => x !== m);
        sparksAt(new THREE.Vector3(m.x, 0.6, m.z), 0xf97316, 30);
        sfx.explosion();
        const d = dist2d(m.x, m.z, p.pos.x, p.pos.z);
        if (d < 2.1) hurtPlayer(26 * (1 - d / 2.6));
      }
    }
  }

  function updateObjective(dt) {
    const obj = g.objective;
    if (!obj) return;
    if (obj.type === 'activate') {
      const inRadius = dist2d(g.player.pos.x, g.player.pos.z, obj.at[0], obj.at[1]) < 3.1;
      if (inRadius && !g.progress.guardsSpawned) {
        g.progress.guardsSpawned = true;
        spawnWave(obj.guards);
        hooks.onBanner('', '⚠️ שומרים מתקרבים — החזיקו מעמד!');
      }
      g.progress.channel = channelStep(g.progress.channel, inRadius, dt, obj.channel);
      if (g.objectiveMesh?.userData.beam) {
        g.objectiveMesh.userData.beam.material.opacity = inRadius ? 0.75 : 0.35;
        g.objectiveMesh.rotation.y += dt * (inRadius ? 2.4 : 0.6);
      }
    }
    if (obj.type === 'collect') {
      for (const c of g.cells) {
        if (c.taken) continue;
        for (const part of c.mesh.userData.spin) { part.rotation.y += dt * 2.4; part.rotation.x += dt * 1.2; }
        c.mesh.position.y = Math.sin(g.time * 2.6 + c.x) * 0.14;
        if (dist2d(g.player.pos.x, g.player.pos.z, c.x, c.z) < 1.7) {
          c.taken = true;
          scene.remove(c.mesh);
          g.progress.collected++;
          g.score += 150;
          sfx.pickup();
          hooks.onBanner('', `🔋 תא אנרגיה ${g.progress.collected}/${obj.count}`);
          if (g.progress.collected < obj.count) spawnWave([['rusher', 1], ['scout', 1]]);
        }
      }
    }
    if (objectiveDone(obj, g.progress)) nextObjective();
  }

  function updatePickups(dt) {
    for (const pk of [...g.pickups]) {
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 2;
      pk.mesh.position.y = Math.sin(g.time * 3 + pk.x) * 0.1;
      const near = dist2d(g.player.pos.x, g.player.pos.z, pk.x, pk.z) < 1.6;
      if (near) {
        if (pk.kind === 'health') g.player.hp = Math.min(PLAYER.maxHp, g.player.hp + 40);
        if (pk.kind === 'ammo') g.ammo = WEAPONS.map((w) => w.mag);
        if (pk.kind === 'overcharge') g.overchargeUntil = g.time + 10;
        sfx.pickup();
        hooks.onBanner('', pk.kind === 'health' ? '💚 +40 חיים'
          : pk.kind === 'ammo' ? '🔋 תחמושת מלאה' : '⚡ עוצמה כפולה ל־10 שניות!');
        scene.remove(pk.mesh);
        g.pickups = g.pickups.filter((x) => x !== pk);
      } else if (pk.life <= 0) {
        scene.remove(pk.mesh);
        g.pickups = g.pickups.filter((x) => x !== pk);
      }
    }
  }

  function updateFx(dt) {
    if (!g) return;
    for (const t of [...g.tracers]) {
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.07);
      if (t.life <= 0) { scene.remove(t.line); g.tracers = g.tracers.filter((x) => x !== t); }
    }
    for (const s of [...g.sparks]) {
      s.life -= dt;
      s.vel.y -= 9 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) { scene.remove(s.mesh); g.sparks = g.sparks.filter((x) => x !== s); }
    }
    for (const r of [...g.rings]) {
      r.life -= dt;
      const scale = 1 + (0.55 - r.life) * 22;
      r.mesh.scale.setScalar(scale);
      r.mesh.material.opacity = Math.max(0, r.life / 0.55) * 0.9;
      if (r.life <= 0) { scene.remove(r.mesh); g.rings = g.rings.filter((x) => x !== r); }
    }
  }

  // Objective marker target (world position) for the HUD diamond.
  function objectiveTarget() {
    if (!g?.objective) return null;
    const obj = g.objective;
    if (obj.type === 'activate') return { x: obj.at[0], y: 2.2, z: obj.at[1] };
    if (obj.type === 'collect') {
      const c = g.cells.find((x) => !x.taken);
      return c ? { x: c.x, y: 1.6, z: c.z } : null;
    }
    if (obj.type === 'boss' && g.boss) {
      const p = g.boss.mesh.position;
      return { x: p.x, y: 5.6, z: p.z };
    }
    // clear: nearest enemy
    let best = null, bd = Infinity;
    for (const e of g.enemies) {
      const d = dist2d(e.mesh.position.x, e.mesh.position.z, g.player.pos.x, g.player.pos.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best ? { x: best.mesh.position.x, y: 2.4, z: best.mesh.position.z } : null;
  }

  function hud() {
    if (!g) return null;
    const w = WEAPONS[g.weaponIndex];
    const target = objectiveTarget();
    let marker = null;
    if (target) {
      const v = new THREE.Vector3(target.x, target.y, target.z).project(camera);
      const behind = v.z > 1;
      marker = {
        x: clamp((v.x * 0.5 + 0.5) * 100, 8, 92),
        y: clamp((-v.y * 0.5 + 0.5) * 100, 8, 88),
        behind,
        dist: Math.round(dist2d(target.x, target.z, g.player.pos.x, g.player.pos.z)),
      };
    }
    return {
      hp: Math.ceil(g.player.hp), maxHp: PLAYER.maxHp,
      score: g.score, kills: g.kills,
      weaponName: w.name, weaponIcon: w.icon,
      ammo: g.ammo[g.weaponIndex], mag: w.mag, reloading: g.reloadT > 0,
      enemiesLeft: g.enemies.length,
      objective: g.objective?.text || '',
      channel: g.objective?.type === 'activate'
        ? g.progress.channel / g.objective.channel : null,
      empReady: g.time >= g.empReadyAt,
      empFrac: g.time >= g.empReadyAt ? 1
        : 1 - (g.empReadyAt - g.time) / PLAYER.empCooldown,
      overcharge: g.time < g.overchargeUntil,
      hurtAgo: g.time - g.player.lastHurt,
      boss: g.boss ? { name: ENEMIES.titan.name, frac: Math.max(0, g.boss.hp / g.boss.maxHp) } : null,
      marker,
      missionName: g.mission.short,
    };
  }

  return {
    start, stop, update, hud, resize,
    jump() {
      if (g && g.player.grounded && !g.over) {
        g.player.vy = PLAYER.jumpVel; g.player.grounded = false;
      }
    },
    reload, emp,
    weapon(i) { if (g && i !== g.weaponIndex) { equip(i); sfx.reload(); } },
    cycleWeapon() { if (g) { equip((g.weaponIndex + 1) % WEAPONS.length); sfx.reload(); } },
    requestLock() { canvas.requestPointerLock?.(); },
    // QA/dev hooks (also used by the settings dev panel).
    dev: {
      skipObjective() { if (g && !g.over) { g.enemies.forEach((e) => scene.remove(e.mesh)); g.enemies = []; if (g.progress) { g.progress.alive = 0; g.progress.spawned = 1; g.progress.channel = 99; g.progress.collected = 99; g.progress.bossDead = true; } } },
      win() { if (g) endMission(true); },
      lose() { if (g) endMission(false); },
      god() { if (g) g.player.hp = 9999; },
      boss() { if (g) { g.objectiveIndex = g.mission.objectives.length - 2; g.enemies.forEach((e) => scene.remove(e.mesh)); g.enemies = []; nextObjective(); } },
      state: () => g,
    },
  };
}
