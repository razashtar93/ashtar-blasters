// Engine: gameplay rules and simulation. startGame() builds the
// state.game object; update(dt) advances it one frame — player
// movement, enemies, boss attacks, Sansa, pickups, projectiles and
// win/lose. No drawing here (render.js) and no menu DOM (ui.js);
// content comes from config.js as data.
import { LEVELS, DIFFICULTIES, WORLD, buildLevelLayout, PICKUPS, bossHpFor, relationName } from "./config.js?v=1.18.1";
import { state, W, H, GROUND } from "./state.js?v=1.18.1";
import { settings, recordResult } from "./storage.js?v=1.18.1";
import { sfx, startMusic, stopMusic } from "./audio.js?v=1.18.1";
import { keys, touch } from "./input.js?v=1.18.1";
import { updateSansaButton } from "./ui.js?v=1.18.1";

const CONSOLES = ["💻", "🎮", "🕹️", "🖥️", "⌨️", "🎧", "📱"]; // Raz only
const BIKE_GEAR = ["🛞", "🪖", "🔧", "⛽", "🧤"]; // Eitan only

// ---------- game state ----------
export function makeEnemy(kind, x, y) {
  return {
    kind, x, y, homeX: x, baseY: y, aggro: false,
    hp: state.game.diff.enemyHp + (kind === "smurf-biker" ? 1 : 0),
    speed: (kind === "smurf-biker" ? 215 : kind === "lion" ? 165 : 115) * state.game.diff.enemySpeed,
    wobble: Math.random() * 10,
  };
}

export function startGame(carry = null) {
  const diff = DIFFICULTIES[state.selDiff];
  const layout = buildLevelLayout(state.selLevel, diff, state.selMode);
  state.game = {
    hero: state.selHero, level: state.selLevel, diff,
    x: 140, y: GROUND, vy: 0, jumps: 0, face: 1, camX: 0,
    lives: carry ? carry.lives : diff.lives, score: carry ? carry.score : 0, kills: 0, fireCd: 0, hurtCd: 0, shield: !!state.selHero.shield,
    worldWidth: layout.width, arenaX: layout.arenaX, portal: null, platforms: layout.platforms, pickups: layout.pickups.map(p => ({ ...p, taken: false })), powerUntil: {}, enemies: [], bubbles: [], particles: [],
    boss: null, bossSpawned: false, sansa: null, sansaTimer: 12 + Math.random() * 14, sansaMeter: state.devSansaPending ? 100 : 35, sansaRescueUsed: false,
    over: false, won: false, t: 0,
  };
  state.game.enemies = layout.enemies.map(e => makeEnemy(e.kind, e.x, e.y));
  state.devSansaPending = false;
  startMusic(state.selLevel);
}

export function spawnEnemy(kind) {
  // Boss summons appear near the boss, already aggro.
  const e = makeEnemy(kind, state.game.boss.x - 160, GROUND);
  e.aggro = true;
  state.game.enemies.push(e);
}

export function spawnBoss() {
  state.game.bossSpawned = true;
  state.game.boss = { x: state.game.worldWidth - 260, y: GROUND, hp: bossHpFor(state.game.level, state.game.diff), maxHp: bossHpFor(state.game.level, state.game.diff), t: 0, throwCd: 1.6, summonCd: 5, attackCd: 2.2, charge: 0, chargeDir: -1 }; state.game.projectiles = [];
}

export function summonSansa() {
  if (!state.game || state.game.sansa) return false;
  state.game.sansa = { x: state.game.camX - 80, y: 400 };
  return true;
}
// Single place that ends a boss fight, so every damage source (bubbles,
// ball rain) triggers the portal/victory instead of leaving a boss at hp<=0.
export function defeatBossIfDead() {
  if (!state.game || !state.game.boss || state.game.boss.hp > 0 || state.game.portal) return false;
  state.game.score += 500; burst(state.game.boss.x, state.game.boss.y - 80);
  state.game.boss = null;
  const isFinalBoss = LEVELS.indexOf(state.game.level) === LEVELS.length - 1;
  if (isFinalBoss || !state.selCampaign) {
    state.game.won = true; stopMusic(); sfx("win"); recordResult(); spawnConfetti();
  } else {
    state.game.portal = { x: state.game.worldWidth - 220, y: GROUND };
    state.game.pickupMsg = { text: `🚪 הילדים ניצחו את ${relationName(state.game.hero, state.game.level)}! היכנסו לפתח`, until: state.game.t + 3 };
  }
  return true;
}

export function spawnConfetti() {
  state.game.confetti = Array.from({ length: 140 }, () => ({
    x: Math.random() * W, y: -Math.random() * H,
    vy: 90 + Math.random() * 160, vx: (Math.random() - 0.5) * 60,
    size: 5 + Math.random() * 8, rot: Math.random() * Math.PI,
    color: ["#facc15", "#38bdf8", "#f472b6", "#4ade80", "#a78bfa"][Math.floor(Math.random() * 5)],
  }));
}
export function burst(x, y, color = "#facc15") {
  for (let i = 0; i < 14; i++) state.game.particles.push({
    x, y, vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 300, life: 0.7, color,
  });
}

export function hurtPlayer(source = "enemy") {
  if (state.devGod || state.game.hurtCd > 0 || state.game.over) return;
  // On "small" the boss is scary but harmless (bossDamage: 0): little
  // kids can bump into him and his attacks without losing hearts.
  const damage = source === "boss" ? state.game.diff.bossDamage : 1;
  if (damage === 0) { state.game.hurtCd = 1.2; burst(state.game.x, state.game.y - 50, "#facc15"); return; }
  if (state.game.shield) { state.game.shield = false; state.game.hurtCd = 1.2; burst(state.game.x, state.game.y - 50, "#a78bfa"); return; }
  if (!state.game.hero.noLose) state.game.lives -= damage;
  state.game.hurtCd = 1.2;
  burst(state.game.x, state.game.y - 50, "#f87171"); sfx("hurt"); if (settings.vibrate && navigator.vibrate) navigator.vibrate(60);
  if (state.game.lives <= 0) { state.game.over = true; stopMusic(); recordResult(); }
}

export function update(dt) {
  if (!state.game) return;
  if (state.game.won || state.game.over) {
    document.getElementById("controls").style.display = "none";
    document.getElementById("sansaBtn").style.display = "none";
  }
  if (state.game.won && state.game.confetti) {
    for (const c of state.game.confetti) {
      c.y += c.vy * dt; c.x += c.vx * dt; c.rot += dt * 3;
      if (c.y > H + 20) { c.y = -20; c.x = Math.random() * W; }
    }
  }
  if (state.game.over || state.game.won) return;
  state.game.t += dt;
  const hero = state.game.hero;
  let left = keys.has("ArrowLeft") || touch.left;
  let right = keys.has("ArrowRight") || touch.right;
  if (state.game.t < (state.game.reverseUntil || 0)) [left, right] = [right, left];
  state.game.crouch = (keys.has("ArrowDown") || touch.down) && state.game.vy === 0;
  const moveSpeed = hero.speed * (state.game.y < GROUND ? 1.18 : 1);
  if (left && !state.game.crouch) { state.game.x -= moveSpeed * dt; state.game.face = -1; }
  if (right && !state.game.crouch) { state.game.x += moveSpeed * dt; state.game.face = 1; }
  // Dash: quick burst with brief invulnerability, for dodging boss attacks.
  state.game.dashCd = Math.max(0, (state.game.dashCd || 0) - dt);
  if ((touch.dash || keys.has("Shift")) && state.game.dashCd <= 0) {
    state.game.dashCd = 1.1; state.game.dashUntil = state.game.t + 0.22; sfx("dash");
    state.game.hurtCd = Math.max(state.game.hurtCd, 0.28);
    burst(state.game.x, state.game.y - 30, "#e0f2fe");
  }
  if (state.game.t < (state.game.dashUntil || 0)) state.game.x += state.game.face * 780 * dt;
  state.game.x = Math.max(40, Math.min(state.game.worldWidth - 40, state.game.x));

  if ((touch.jump || (keys.has("ArrowUp") && !keys.has(" "))) && !state.game.jumpHeld) {
    const maxJumps = hero.doubleJump ? 2 : 1;
    if (state.game.jumps < maxJumps) { state.game.vy = -hero.jump * 1.12; state.game.jumps++; sfx("jump"); }
  }
  state.game.jumpHeld = touch.jump || (keys.has("ArrowUp") && !keys.has(" "));
  state.game.vy += 1250 * dt;
  const prevY = state.game.y;
  state.game.y += state.game.vy * dt;
  if (state.game.vy >= 0) {
    for (const pf of state.game.platforms) {
      if (state.game.x > pf.x && state.game.x < pf.x + pf.w && prevY <= pf.y && state.game.y >= pf.y) {
        state.game.y = pf.y; state.game.vy = 0; state.game.jumps = 0;
      }
    }
  }
  if (state.game.y >= GROUND) { state.game.y = GROUND; state.game.vy = 0; state.game.jumps = 0; }
  // Camera follows the player; it locks inside the boss arena.
  const camTarget = state.game.bossSpawned
    ? state.game.worldWidth - W
    : Math.max(0, Math.min(state.game.worldWidth - W, state.game.x - W * 0.38));
  state.game.camX += (camTarget - state.game.camX) * Math.min(1, dt * 5);

  state.game.fireCd -= dt; state.game.hurtCd -= dt;
  if ((keys.has(" ") || touch.fire) && state.game.fireCd <= 0) {
    sfx("shoot"); state.game.fireCd = hero.fireRate * (state.game.t < (state.game.powerUntil.rapid || 0) ? 0.45 : 1);
    let aimAngle;
    if (touch.aiming) {
      aimAngle = Math.atan2(touch.aimY, touch.aimX);
      if (Math.abs(touch.aimX) > 0.2) state.game.face = touch.aimX > 0 ? 1 : -1;
    } else {
      const aim = (keys.has("ArrowUp") || touch.up) ? -0.55 : (keys.has("ArrowDown") || touch.down) && state.game.y < GROUND ? 0.55 : 0;
      aimAngle = state.game.face > 0 ? aim : Math.PI - aim;
    }
    const spread = hero.spread === 3 || state.game.t < (state.game.powerUntil.power || 0) ? 3 : 1;
    const angles = spread === 3 ? [-0.18, 0, 0.18] : [0];
    for (const a of angles) state.game.bubbles.push({
      x: state.game.x + Math.cos(aimAngle) * 36, y: state.game.y - (state.game.crouch ? 34 : 58) + Math.sin(aimAngle) * 10,
      vx: 560 * Math.cos(aimAngle + a), vy: 560 * Math.sin(aimAngle + a), r: hero.bubble * (state.game.t < (state.game.powerUntil.big || 0) ? 2.2 : 1),
    });
  }

  for (const pk of state.game.pickups) {
    if (pk.taken) continue;
    if (Math.abs(pk.x - state.game.x) < 46 && Math.abs(pk.y - (state.game.y - 40)) < 58) {
      pk.taken = true;
      const def = PICKUPS[pk.kind];
      state.game.score += def.score || 0;
      if (pk.kind === "heart") state.game.lives = Math.min(6, state.game.lives + 1);
      if (def.seconds) state.game.powerUntil[pk.kind] = state.game.t + def.seconds;
      state.game.pickupMsg = { text: `${def.emoji} ${def.label}!`, until: state.game.t + 1.6 };
      burst(pk.x, pk.y, "#facc15"); sfx("pickup");
    }
  }
  if (!state.game.bossSpawned && state.game.x >= state.game.arenaX) { spawnBoss(); sfx("warn"); }
  if (state.game.portal && Math.abs(state.game.x - state.game.portal.x) < 56) {
    const idx = LEVELS.indexOf(state.game.level);
    if (state.selCampaign && idx < LEVELS.length - 1) {
      state.selLevel = LEVELS[idx + 1];
      startGame({ lives: Math.min(6, state.game.lives + 1), score: state.game.score });
      return;
    }
    state.game.won = true; stopMusic(); sfx("win"); recordResult(); spawnConfetti();
  }

  // Sansa the caped dog always comes to help
  state.game.sansaMeter = Math.min(100, state.game.sansaMeter + dt * 1.6);
  state.game.sansaTimer -= dt;
  if (!state.game.sansa && state.game.sansaTimer <= 0) {
    state.game.sansaTimer = 16 + Math.random() * 16;
    summonSansa(); sfx("bark"); setTimeout(() => sfx("bark"), 190); setTimeout(() => sfx("bark"), 380);
    state.game.pickupMsg = { text: "🐶 סאנסה מתרסקת על האויבים!", until: state.game.t + 1.6 };
  }
  if (!state.game.sansa && state.game.lives === 1 && !state.game.sansaRescueUsed && !state.game.hero.noLose) {
    state.game.sansaRescueUsed = true;
    summonSansa();
    state.game.pickupMsg = { text: "🐶 סאנסה באה להציל!", until: state.game.t + 1.8 };
  }
  updateSansaButton();
  if (state.game.sansa) {
    state.game.sansa.x += 520 * dt;
    state.game.sansa.y = 400 + Math.sin(state.game.t * 6) * 30; // low swoop: reaches ground enemies (y=470), not just flyers
    for (const e of state.game.enemies) if (Math.abs(e.x - state.game.sansa.x) < 70 && Math.abs(e.y - state.game.sansa.y) < 120) e.hp = 0;
    if (state.game.sansa.x > state.game.camX + W + 100) state.game.sansa = null;
  }

  if (state.game.ballRain) {
    for (const b of state.game.ballRain) { b.y += b.vy * dt; if (b.y > GROUND + 30) b.y = GROUND + 30; }
    if (state.game.ballRain.every(b => b.y >= GROUND + 30)) state.game.ballRain = null;
  }
  for (const e of state.game.enemies) {
    if (e.kind === "toy") {
      e.x -= e.speed * dt; e.vy = (e.vy || 0) + 900 * dt; e.y += e.vy * dt;
      if (e.y > GROUND) e.hp = 0;
    } else {
      const dist = Math.abs(e.x - state.game.x);
      if (!e.aggro && dist < WORLD.aggroRange) e.aggro = true;
      if (e.aggro) {
        const dir = Math.sign(state.game.x - e.x) || -1;
        if (dist > 44) e.x += dir * e.speed * dt;
        if (e.kind === "space-ranger") {
          // Dive straight at the player and crash into them.
          const dx = state.game.x - e.x, dy = (state.game.y - 36) - e.y;
          const len = Math.hypot(dx, dy) || 1;
          e.x += (dx / len) * 300 * dt;
          e.y += (dy / len) * 300 * dt;
        }
      } else {
        // Idle at home: bears dance, others patrol a little.
        e.x = e.homeX + Math.sin(state.game.t * 0.7 + e.wobble) * 26;
      }
      if (e.kind === "bear") e.y = e.baseY - Math.abs(Math.sin(state.game.t * 5 + e.wobble)) * 34;
      if (e.kind === "space-ranger" && !e.aggro) e.y = e.baseY - 150 + Math.sin(state.game.t * 2 + e.wobble) * 18;
    }
    if (Math.abs(e.x - state.game.x) < 46 && Math.abs(e.y - state.game.y) < (state.game.crouch ? 40 : 68)) { e.hp = 0; hurtPlayer(e.kind === "toy" ? "boss" : "enemy"); }
  }

  if (state.game.boss) {
    const boss = state.game.boss;
    boss.t += dt;
    boss.throwCd -= dt; boss.summonCd -= dt; boss.attackCd -= dt;
    const homeX = state.game.worldWidth - 260;
    if (boss.charge > 0) {
      // Eitan charges across the arena on the motorcycle.
      boss.charge -= dt;
      boss.x += boss.chargeDir * 620 * dt;
      if (boss.x < state.game.arenaX + 90) boss.chargeDir = 1;
      if (boss.x > homeX + 60) { boss.charge = 0; boss.x = homeX; }
      // Eitan wheelies/jumps during the charge: crouch to duck under him,
      // or time a jump over the bike.
      boss.y = GROUND - Math.sin(Math.min(1, (2.4 - boss.charge) / 2.4) * Math.PI) * 96;
    } else {
      boss.x = homeX + Math.sin(boss.t * 0.9) * 70;
      boss.y = GROUND - Math.abs(Math.sin(boss.t * 2.2)) * 30;
    }
    if (boss.attackCd <= 0) {
      boss.attackCd = 2.6;
      if (state.game.level.id === "ohad") {
        // Power chord: a sound wave rolling on the ground, jump over it.
        state.game.projectiles.push({ kind: "wave", x: boss.x - 60, y: GROUND - 22, vx: -235, vy: 0 });
        state.game.pickupMsg = { text: "🎸 אקורד חזק! קפצו!", until: state.game.t + 1.2 };
      } else if (state.game.level.id === "eitan") {
        boss.charge = 2.4; boss.chargeDir = -1;
        state.game.pickupMsg = { text: "🏍️ איתן קופץ עם האופנוע! התכופפו מתחתיו!", until: state.game.t + 1.4 };
      } else {
        // Raz changes the rules: controls reverse for a few seconds.
        const reversed = state.game.diff !== DIFFICULTIES.small;
        if (reversed) state.game.reverseUntil = state.game.t + 4;
        state.game.pickupMsg = { text: reversed ? "😂 רז שינה את החוקים! הכיוונים הפוכים!" : "😂 רז ניסה לשנות את החוקים!", until: state.game.t + 1.6 };
        for (let i = 0; i < 3; i++)
          state.game.enemies.push({ kind: "toy", emoji: CONSOLES[(state.game.t * 7 + i) % CONSOLES.length | 0], x: boss.x - 50, y: boss.y - 130, hp: 1, speed: 200 + i * 70, wobble: 0, vy: -260 - i * 60 });
      }
    }
    if (state.game.level.id === "ohad" && boss.throwCd <= 0) {
      // Solo: music notes fall from above.
      boss.throwCd = 1.7;
      state.game.projectiles.push({ kind: "note", x: state.game.x + (Math.random() - 0.5) * 300, y: 40, vx: -30, vy: 0, warnUntil: state.game.t + 0.55 });
    } else if (state.game.level.id !== "ohad" && boss.throwCd <= 0) {
      boss.throwCd = 1.9;
      const thrown = state.game.level.id === "eitan" ? BIKE_GEAR : CONSOLES;
      state.game.enemies.push({ kind: "toy", emoji: thrown[Math.floor(Math.random() * thrown.length)], x: boss.x - 50, y: boss.y - 120, hp: 1, speed: 260, wobble: 0, vy: -160 });
    }
    if (boss.summonCd <= 0 && boss.hp < boss.maxHp * 0.6) {
      boss.summonCd = 6;
      spawnEnemy(state.game.level.summon[Math.floor(Math.random() * state.game.level.summon.length)]);
    }
    if (Math.abs(boss.x - state.game.x) < 76 && Math.abs(boss.y - state.game.y) < (state.game.crouch ? 58 : 104)) hurtPlayer("boss");
  }
  for (const pr of state.game.projectiles || []) {
    if (pr.warnUntil && state.game.t < pr.warnUntil) continue;
    if (pr.kind === "note" && pr.vy === 0) pr.vy = 265;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt;
    if (Math.abs(pr.x - state.game.x) < 42 && Math.abs(pr.y - (state.game.y - 40)) < 52) { pr.dead = true; hurtPlayer("boss"); }
    if (pr.y > GROUND + 10 || pr.x < state.game.camX - 80) pr.dead = true;
  }
  if (state.game.projectiles) state.game.projectiles = state.game.projectiles.filter(pr => !pr.dead);

  for (const b of state.game.bubbles) { b.x += b.vx * dt; b.y += b.vy * dt; }
  for (const b of state.game.bubbles) {
    for (const e of state.game.enemies) {
      if (e.hp > 0 && Math.abs(b.x - e.x) < 52 && Math.abs(b.y - (e.y - 44)) < 58) {
        e.hp -= 1; b.dead = true; burst(b.x, b.y, "#7dd3fc"); sfx("hit");
      }
    }
    if (state.game.boss && Math.abs(b.x - state.game.boss.x) < 66 && Math.abs(b.y - (state.game.boss.y - 80)) < 96) {
      b.dead = true; burst(b.x, b.y, "#fda4af");
      if (state.game.t >= (state.game.bossHitCd || 0)) { state.game.boss.hp -= 1; state.game.bossHitCd = state.game.t + 0.09; }
      defeatBossIfDead();
    }
  }
  state.game.bubbles = state.game.bubbles.filter(b => !b.dead && b.x > state.game.camX - 60 && b.x < state.game.camX + W + 60);
  const before = state.game.enemies.length;
  state.game.enemies = state.game.enemies.filter(e => e.hp > 0);
  const killed = before - state.game.enemies.length;
  if (killed > 0) { state.game.sansaMeter = Math.min(100, state.game.sansaMeter + killed * 9); state.game.kills += killed; state.game.score += killed * 50; if (hero.healer && state.game.kills % 6 === 0) state.game.lives = Math.min(6, state.game.lives + 1); }

  for (const p of state.game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.life -= dt; }
  state.game.particles = state.game.particles.filter(p => p.life > 0);
}

