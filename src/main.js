import { HEROES, LEVELS, DIFFICULTIES, WORLD, buildLevelLayout, PICKUPS, bossHpFor, MODES, relationName } from "./config.js";

const W = 960, H = 540, GROUND = 470;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const menu = document.getElementById("menu");

const sprites = {};
for (const name of ["bear", "smurf-biker", "space-ranger", "lion"]) {
  const img = new Image();
  img.src = `./assets/${name}.png`;
  sprites[name] = img;
}

let selHero = HEROES[0], selLevel = LEVELS[0], selDiff = "medium", selMode = "regular", selCampaign = true;
let game = null;
const keys = new Set();
const touch = { left: false, right: false, jump: false, fire: false, up: false, down: false, dash: false, aimX: 1, aimY: 0, aiming: false };

const CONSOLES = ["💻", "🎮", "🕹️", "🖥️", "⌨️", "🎧", "📱"]; // Raz only
const BIKE_GEAR = ["🛞", "🪖", "🔧", "⛽", "🧤"]; // Eitan only
// ---------- saved progress & best scores (localStorage) ----------
const save = {
  best: Number(localStorage.getItem("ab-best") || 0),
  unlocked: Number(localStorage.getItem("ab-unlocked") || 0), // furthest level index reached
  wins: Number(localStorage.getItem("ab-wins") || 0),
};

// ---------- menu ----------
function buildMenu() {
  const heroesEl = document.getElementById("heroes");
  heroesEl.innerHTML = "";
  for (const hero of HEROES) {
    const b = document.createElement("button");
    b.className = "card" + (hero === selHero ? " sel" : "");
    b.style.background = hero.color + "33";
    b.style.color = "#fff";
    b.innerHTML = `<span style="font-size:30px">🦸</span><br>${hero.name} · ${hero.age}<small>${hero.title} · ${hero.ability}</small><small>טמפלייט, תמונה בהמשך</small>`;
    b.onclick = () => { selHero = hero; buildMenu(); };
    heroesEl.appendChild(b);
  }
  const levelsEl = document.getElementById("levels");
  levelsEl.innerHTML = "";
  if (save.best > 0) {
    const info = document.createElement("span");
    info.className = "pill";
    info.textContent = `🏆 שיא: ${save.best} · ניצחונות: ${save.wins}`;
    levelsEl.appendChild(info);
  }
  if (save.unlocked > 0 && save.unlocked < LEVELS.length) {
    const cont = document.createElement("button");
    cont.className = "pill";
    cont.textContent = `⏩ המשיכו מ${relationName(selHero, LEVELS[save.unlocked])}`;
    cont.onclick = () => { selCampaign = true; selLevel = LEVELS[save.unlocked]; buildMenu(); };
    levelsEl.appendChild(cont);
  }
  const campaignBtn = document.createElement("button");
  campaignBtn.className = "pill" + (selCampaign ? " sel" : "");
  campaignBtn.textContent = `🎮 משחק מלא: ${LEVELS.map(l => relationName(selHero, l)).join(" ← ")}`;
  campaignBtn.onclick = () => { selCampaign = true; selLevel = LEVELS[0]; buildMenu(); };
  levelsEl.appendChild(campaignBtn);
  LEVELS.forEach((level, i) => {
    const b = document.createElement("button");
    b.className = "pill" + (!selCampaign && level === selLevel ? " sel" : "");
    b.textContent = `רק שלב ${i + 1}: ${relationName(selHero, level)}`;
    b.onclick = () => { selCampaign = false; selLevel = level; buildMenu(); };
    levelsEl.appendChild(b);
  });
  const diffsEl = document.getElementById("diffs");
  diffsEl.innerHTML = "";
  for (const [key, diff] of Object.entries(DIFFICULTIES)) {
    const b = document.createElement("button");
    b.className = "pill" + (key === selDiff ? " sel" : "");
    b.textContent = diff.label;
    b.onclick = () => { selDiff = key; buildMenu(); };
    diffsEl.appendChild(b);
  }
  const modesEl = document.getElementById("modes");
  modesEl.innerHTML = "";
  for (const [key, mode] of Object.entries(MODES)) {
    const b = document.createElement("button");
    b.className = "pill" + (key === selMode ? " sel" : "");
    b.textContent = selDiff === "small" && key === "regular" ? mode.label + " (קטנים: תמיד מקוצר)" : mode.label;
    b.onclick = () => { selMode = key; buildMenu(); };
    modesEl.appendChild(b);
  }
}
buildMenu();
document.getElementById("play").onclick = () => {
  menu.style.display = "none";
  document.getElementById("controls").style.display = "flex";
  document.getElementById("sansaBtn").style.display = "block";
  startGame();
};
document.getElementById("fsBtn").onclick = async () => {
  // iPhone Safari has no element fullscreen, so use a CSS fullscreen
  // that fills the viewport, and try the real API where it exists.
  document.body.classList.toggle("fake-fullscreen"); window.scrollTo(0, 1);
  const stage = document.getElementById("stage");
  try {
    if (document.body.classList.contains("fake-fullscreen")) {
      if (stage.requestFullscreen) await stage.requestFullscreen();
      else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen();
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape").catch(() => {});
    } else if (document.fullscreenElement) await document.exitFullscreen();
  } catch { /* CSS fullscreen already applied */ }
};

// ---------- audio: tiny original chiptune loop + synth sound effects ----------
const settings = {
  sound: localStorage.getItem("ab-sound") !== "off",
  music: localStorage.getItem("ab-music") !== "off",
  vibrate: localStorage.getItem("ab-vibrate") !== "off",
};
function saveSetting(key, value) { localStorage.setItem("ab-" + key, value ? "on" : "off"); }
function refreshSettings() {
  document.getElementById("setSound").textContent = settings.sound ? "🔊 אפקטים: פועל" : "🔇 אפקטים: כבוי";
  document.getElementById("setMusic").textContent = settings.music ? "🎵 מוזיקה: פועל" : "🎵 מוזיקה: כבוי";
  document.getElementById("setVibrate").textContent = settings.vibrate ? "📳 רטט: פועל" : "📳 רטט: כבוי";
}
document.getElementById("settingsBtn").addEventListener("pointerup", () => {
  document.getElementById("settingsModal").style.display = "grid";
  refreshSettings();
});
document.getElementById("settingsClose").onclick = () => {
  document.getElementById("settingsModal").style.display = "none";
};
document.getElementById("settingsModal").addEventListener("click", e => {
  if (e.target.id === "settingsModal") e.target.style.display = "none";
});
document.getElementById("setSound").onclick = () => { settings.sound = !settings.sound; saveSetting("sound", settings.sound); refreshSettings(); if (settings.sound) sfx("pickup"); };
document.getElementById("setMusic").onclick = () => { settings.music = !settings.music; saveSetting("music", settings.music); refreshSettings(); if (!settings.music) stopMusic(); };
document.getElementById("setVibrate").onclick = () => { settings.vibrate = !settings.vibrate; saveSetting("vibrate", settings.vibrate); refreshSettings(); };
// iOS: AudioContext starts suspended until a real user gesture resumes it.
function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== "running") audioCtx.resume();
    // iOS needs an actual buffer played inside the gesture to unlock output.
    const buffer = audioCtx.createBuffer(1, 1, 22050);
    const src = audioCtx.createBufferSource();
    src.buffer = buffer; src.connect(audioCtx.destination); src.start(0);
  } catch { /* no audio */ }
}
let devGod = false;
let devSansaPending = false; // settings are only reachable from the menu, before a game exists
document.getElementById("devToggle").onclick = () => {
  const panel = document.getElementById("devPanel");
  panel.style.display = panel.style.display === "none" ? "flex" : "none";
};
document.getElementById("devUnlock").onclick = e => {
  // Point "continue" at the final boss so the unlock is visible in the menu;
  // LEVELS.length would hide the continue button entirely.
  save.unlocked = LEVELS.length - 1; localStorage.setItem("ab-unlocked", save.unlocked);
  e.currentTarget.textContent = "🔓 הכול פתוח ✓";
  buildMenu();
};
document.getElementById("devBoss").onclick = () => {
  document.getElementById("settingsModal").style.display = "none";
  document.getElementById("play").click();
  if (game) { game.x = game.arenaX + 40; }
};
document.getElementById("devWin").onclick = () => {
  document.getElementById("settingsModal").style.display = "none";
  document.getElementById("play").click();
  if (game) { game.score = 1234; game.won = true; stopMusic(); spawnConfetti(); }
};
document.getElementById("devLose").onclick = () => {
  document.getElementById("settingsModal").style.display = "none";
  document.getElementById("play").click();
  if (game) { game.score = 555; game.over = true; stopMusic(); }
};
document.getElementById("devGod").onclick = e => {
  devGod = !devGod;
  e.currentTarget.textContent = devGod ? "🛡️ חסינות: פועל" : "🛡️ חסינות";
};
document.getElementById("devSansa").onclick = e => {
  if (game) { game.sansaMeter = 100; updateSansaButton(); }
  else { devSansaPending = true; e.currentTarget.textContent = "⚽ מד כדורים: מלא במשחק הבא ✓"; }
};
document.getElementById("testSound").onclick = () => { unlockAudio(); sfx("win"); };
window.addEventListener("pointerdown", unlockAudio);
window.addEventListener("touchend", unlockAudio);
function sfx(kind) {
  if (!settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = {
      shoot: [660, 0.06, "sine"], hit: [220, 0.08, "square"], pickup: [880, 0.12, "sine"],
      hurt: [140, 0.18, "sawtooth"], jump: [440, 0.1, "sine"], dash: [990, 0.08, "triangle"],
      warn: [196, 0.25, "square"], bark: [520, 0.16, "sawtooth"], sansa: [523, 0.14, "triangle"], win: [784, 0.35, "triangle"],
    }[kind];
    if (!notes) return;
    const [freq, dur, type] = notes;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * (kind === "jump" || kind === "pickup" ? 1.6 : 0.6)), audioCtx.currentTime + dur);
    gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
    if (kind === "win") setTimeout(() => sfx("pickup"), 160);
  } catch { /* no audio */ }
}
let audioCtx = null, musicTimer = null, noteIdx = 0;
// Rich per-level music: lead melody + bass line + kick/hat drums, all
// synthesized. Each level has its own tempo, wave and pattern.
const MUSIC = {
  ohad: { tempo: 215, wave: "sawtooth",
    lead: [330, 0, 392, 494, 587, 0, 494, 392, 330, 0, 392, 494, 440, 392, 330, 0],
    bass: [82, 82, 98, 82, 110, 110, 98, 82] },
  eitan: { tempo: 165, wave: "square",
    lead: [392, 494, 587, 494, 659, 587, 494, 392, 440, 494, 587, 784, 659, 587, 494, 0],
    bass: [98, 98, 98, 123, 98, 98, 147, 123] },
};
function tone(freq, dur, type, vol, slideTo) {
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function startMusic(level) {
  stopMusic();
  if (!settings.music) return;
  unlockAudio();
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (level.id === "raz") { startEpicMusic(); return; }
    const song = MUSIC[level.id] || MUSIC.ohad;
    let step = 0;
    const tick = () => {
      const leadNote = song.lead[step % song.lead.length];
      if (leadNote) tone(leadNote, 0.19, song.wave, 0.045);
      if (step % 2 === 0) tone(song.bass[(step / 2) % song.bass.length | 0], 0.2, "triangle", 0.11);
      if (step % 4 === 0) tone(150, 0.13, "sine", 0.13, 45); // kick
      if (step % 4 === 2) tone(6000, 0.04, "square", 0.012); // hat
      step++;
    };
    tick();
    musicTimer = setInterval(tick, song.tempo);
  } catch { /* no audio, game still works */ }
}
// Original epic violin-metal for the final boss: fast minor arpeggio lead
// with vibrato over palm-muted chugs and a driving kick/hat pattern.
function startEpicMusic() {
  const lead = [440, 523, 659, 880, 784, 659, 523, 659, 440, 523, 659, 1047, 880, 784, 659, 587];
  const chug = [110, 110, 110, 131, 110, 110, 98, 98];
  let step = 0;
  const tick = () => {
    const t = audioCtx.currentTime;
    // violin-ish lead: sawtooth + vibrato, lowpassed
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter();
    osc.type = "sawtooth";
    osc.frequency.value = lead[step % lead.length];
    const vib = audioCtx.createOscillator(), vibGain = audioCtx.createGain();
    vib.frequency.value = 6; vibGain.gain.value = 6;
    vib.connect(vibGain).connect(osc.frequency);
    filter.type = "lowpass"; filter.frequency.value = 2600;
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(filter).connect(gain).connect(audioCtx.destination);
    osc.start(t); vib.start(t); osc.stop(t + 0.17); vib.stop(t + 0.17);
    // palm-muted guitar chug every other step
    if (step % 2 === 0) {
      const g = audioCtx.createOscillator(), gg = audioCtx.createGain();
      g.type = "square"; g.frequency.value = chug[(step / 2) % chug.length | 0];
      gg.gain.setValueAtTime(0.05, t);
      gg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      g.connect(gg).connect(audioCtx.destination);
      g.start(t); g.stop(t + 0.1);
    }
    // kick on quarters, hat offbeat (noise burst)
    if (step % 4 === 0) {
      const k = audioCtx.createOscillator(), kg = audioCtx.createGain();
      k.frequency.setValueAtTime(150, t);
      k.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      kg.gain.setValueAtTime(0.12, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      k.connect(kg).connect(audioCtx.destination);
      k.start(t); k.stop(t + 0.14);
    }
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 150);
}
function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }

function recordResult() {
  game.newRecord = game.score > save.best;
  if (game.newRecord) { save.best = game.score; localStorage.setItem("ab-best", save.best); }
  const idx = LEVELS.indexOf(game.level);
  if (game.won) {
    save.wins++; localStorage.setItem("ab-wins", save.wins);
    if (idx + 1 > save.unlocked) { save.unlocked = idx + 1; localStorage.setItem("ab-unlocked", save.unlocked); }
  }
}

// ---------- game state ----------
function makeEnemy(kind, x, y) {
  return {
    kind, x, y, homeX: x, baseY: y, aggro: false,
    hp: game.diff.enemyHp + (kind === "smurf-biker" ? 1 : 0),
    speed: (kind === "smurf-biker" ? 215 : kind === "lion" ? 165 : 115) * game.diff.enemySpeed,
    wobble: Math.random() * 10,
  };
}

function startGame(carry = null) {
  const diff = DIFFICULTIES[selDiff];
  const layout = buildLevelLayout(selLevel, diff, selMode);
  game = {
    hero: selHero, level: selLevel, diff,
    x: 140, y: GROUND, vy: 0, jumps: 0, face: 1, camX: 0,
    lives: carry ? carry.lives : diff.lives, score: carry ? carry.score : 0, kills: 0, fireCd: 0, hurtCd: 0, shield: !!selHero.shield,
    worldWidth: layout.width, arenaX: layout.arenaX, portal: null, platforms: layout.platforms, pickups: layout.pickups.map(p => ({ ...p, taken: false })), powerUntil: {}, enemies: [], bubbles: [], particles: [],
    boss: null, bossSpawned: false, sansa: null, sansaTimer: 12 + Math.random() * 14, sansaMeter: devSansaPending ? 100 : 35, sansaRescueUsed: false,
    over: false, won: false, t: 0,
  };
  game.enemies = layout.enemies.map(e => makeEnemy(e.kind, e.x, e.y));
  devSansaPending = false;
  startMusic(selLevel);
}

function spawnEnemy(kind) {
  // Boss summons appear near the boss, already aggro.
  const e = makeEnemy(kind, game.boss.x - 160, GROUND);
  e.aggro = true;
  game.enemies.push(e);
}

function spawnBoss() {
  game.bossSpawned = true;
  game.boss = { x: game.worldWidth - 260, y: GROUND, hp: bossHpFor(game.level, game.diff), maxHp: bossHpFor(game.level, game.diff), t: 0, throwCd: 1.6, summonCd: 5, attackCd: 2.2, charge: 0, chargeDir: -1 }; game.projectiles = [];
}

function summonSansa() {
  if (!game || game.sansa) return false;
  game.sansa = { x: game.camX - 80, y: 400 };
  return true;
}
// Single place that ends a boss fight, so every damage source (bubbles,
// ball rain) triggers the portal/victory instead of leaving a boss at hp<=0.
function defeatBossIfDead() {
  if (!game || !game.boss || game.boss.hp > 0 || game.portal) return false;
  game.score += 500; burst(game.boss.x, game.boss.y - 80);
  game.boss = null;
  const isFinalBoss = LEVELS.indexOf(game.level) === LEVELS.length - 1;
  if (isFinalBoss || !selCampaign) {
    game.won = true; stopMusic(); sfx("win"); recordResult(); spawnConfetti();
  } else {
    game.portal = { x: game.worldWidth - 220, y: GROUND };
    game.pickupMsg = { text: `🚪 הילדים ניצחו את ${relationName(game.hero, game.level)}! היכנסו לפתח`, until: game.t + 3 };
  }
  return true;
}
const sansaBtn = document.getElementById("sansaBtn");
function updateSansaButton() {
  if (!game) return;
  const ready = game.sansaMeter >= 100;
  sansaBtn.style.display = ready && !game.won && !game.over ? "block" : "none";
  sansaBtn.classList.toggle("ready", ready);
}
const BALLS = ["⚽", "🏀", "🎾", "🏐", "⚾", "🎱"];
sansaBtn.addEventListener("pointerdown", e => {
  e.preventDefault();
  if (game && game.sansaMeter >= 100) {
    game.sansaMeter = 0;
    game.ballRain = Array.from({ length: 36 }, (_, i) => ({
      x: game.camX + Math.random() * W, y: -40 - Math.random() * 320,
      vy: 420 + Math.random() * 260, emoji: BALLS[i % BALLS.length],
    }));
    for (const en of game.enemies) if (en.x > game.camX - 40 && en.x < game.camX + W + 40) en.hp = 0;
    if (game.boss) game.boss.hp -= 18;
    game.pickupMsg = { text: "⚽ גשם כדורים!", until: game.t + 1.6 }; sfx("win");
    defeatBossIfDead(); // ball rain can be the finishing blow
    updateSansaButton();
  }
});

function spawnConfetti() {
  game.confetti = Array.from({ length: 140 }, () => ({
    x: Math.random() * W, y: -Math.random() * H,
    vy: 90 + Math.random() * 160, vx: (Math.random() - 0.5) * 60,
    size: 5 + Math.random() * 8, rot: Math.random() * Math.PI,
    color: ["#facc15", "#38bdf8", "#f472b6", "#4ade80", "#a78bfa"][Math.floor(Math.random() * 5)],
  }));
}
function burst(x, y, color = "#facc15") {
  for (let i = 0; i < 14; i++) game.particles.push({
    x, y, vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 300, life: 0.7, color,
  });
}

function hurtPlayer(source = "enemy") {
  if (devGod || game.hurtCd > 0 || game.over) return;
  // On "small" the boss is scary but harmless (bossDamage: 0): little
  // kids can bump into him and his attacks without losing hearts.
  const damage = source === "boss" ? game.diff.bossDamage : 1;
  if (damage === 0) { game.hurtCd = 1.2; burst(game.x, game.y - 50, "#facc15"); return; }
  if (game.shield) { game.shield = false; game.hurtCd = 1.2; burst(game.x, game.y - 50, "#a78bfa"); return; }
  if (!game.hero.noLose) game.lives -= damage;
  game.hurtCd = 1.2;
  burst(game.x, game.y - 50, "#f87171"); sfx("hurt"); if (settings.vibrate && navigator.vibrate) navigator.vibrate(60);
  if (game.lives <= 0) { game.over = true; stopMusic(); recordResult(); }
}

function update(dt) {
  if (!game) return;
  if (game.won || game.over) {
    document.getElementById("controls").style.display = "none";
    document.getElementById("sansaBtn").style.display = "none";
  }
  if (game.won && game.confetti) {
    for (const c of game.confetti) {
      c.y += c.vy * dt; c.x += c.vx * dt; c.rot += dt * 3;
      if (c.y > H + 20) { c.y = -20; c.x = Math.random() * W; }
    }
  }
  if (game.over || game.won) return;
  game.t += dt;
  const hero = game.hero;
  let left = keys.has("ArrowLeft") || touch.left;
  let right = keys.has("ArrowRight") || touch.right;
  if (game.t < (game.reverseUntil || 0)) [left, right] = [right, left];
  game.crouch = (keys.has("ArrowDown") || touch.down) && game.vy === 0;
  const moveSpeed = hero.speed * (game.y < GROUND ? 1.18 : 1);
  if (left && !game.crouch) { game.x -= moveSpeed * dt; game.face = -1; }
  if (right && !game.crouch) { game.x += moveSpeed * dt; game.face = 1; }
  // Dash: quick burst with brief invulnerability, for dodging boss attacks.
  game.dashCd = Math.max(0, (game.dashCd || 0) - dt);
  if ((touch.dash || keys.has("Shift")) && game.dashCd <= 0) {
    game.dashCd = 1.1; game.dashUntil = game.t + 0.22; sfx("dash");
    game.hurtCd = Math.max(game.hurtCd, 0.28);
    burst(game.x, game.y - 30, "#e0f2fe");
  }
  if (game.t < (game.dashUntil || 0)) game.x += game.face * 780 * dt;
  game.x = Math.max(40, Math.min(game.worldWidth - 40, game.x));

  if ((touch.jump || (keys.has("ArrowUp") && !keys.has(" "))) && !game.jumpHeld) {
    const maxJumps = hero.doubleJump ? 2 : 1;
    if (game.jumps < maxJumps) { game.vy = -hero.jump * 1.12; game.jumps++; sfx("jump"); }
  }
  game.jumpHeld = touch.jump || (keys.has("ArrowUp") && !keys.has(" "));
  game.vy += 1250 * dt;
  const prevY = game.y;
  game.y += game.vy * dt;
  if (game.vy >= 0) {
    for (const pf of game.platforms) {
      if (game.x > pf.x && game.x < pf.x + pf.w && prevY <= pf.y && game.y >= pf.y) {
        game.y = pf.y; game.vy = 0; game.jumps = 0;
      }
    }
  }
  if (game.y >= GROUND) { game.y = GROUND; game.vy = 0; game.jumps = 0; }
  // Camera follows the player; it locks inside the boss arena.
  const camTarget = game.bossSpawned
    ? game.worldWidth - W
    : Math.max(0, Math.min(game.worldWidth - W, game.x - W * 0.38));
  game.camX += (camTarget - game.camX) * Math.min(1, dt * 5);

  game.fireCd -= dt; game.hurtCd -= dt;
  if ((keys.has(" ") || touch.fire) && game.fireCd <= 0) {
    sfx("shoot"); game.fireCd = hero.fireRate * (game.t < (game.powerUntil.rapid || 0) ? 0.45 : 1);
    let aimAngle;
    if (touch.aiming) {
      aimAngle = Math.atan2(touch.aimY, touch.aimX);
      if (Math.abs(touch.aimX) > 0.2) game.face = touch.aimX > 0 ? 1 : -1;
    } else {
      const aim = (keys.has("ArrowUp") || touch.up) ? -0.55 : (keys.has("ArrowDown") || touch.down) && game.y < GROUND ? 0.55 : 0;
      aimAngle = game.face > 0 ? aim : Math.PI - aim;
    }
    const spread = hero.spread === 3 || game.t < (game.powerUntil.power || 0) ? 3 : 1;
    const angles = spread === 3 ? [-0.18, 0, 0.18] : [0];
    for (const a of angles) game.bubbles.push({
      x: game.x + Math.cos(aimAngle) * 36, y: game.y - (game.crouch ? 34 : 58) + Math.sin(aimAngle) * 10,
      vx: 560 * Math.cos(aimAngle + a), vy: 560 * Math.sin(aimAngle + a), r: hero.bubble * (game.t < (game.powerUntil.big || 0) ? 2.2 : 1),
    });
  }

  for (const pk of game.pickups) {
    if (pk.taken) continue;
    if (Math.abs(pk.x - game.x) < 46 && Math.abs(pk.y - (game.y - 40)) < 58) {
      pk.taken = true;
      const def = PICKUPS[pk.kind];
      game.score += def.score || 0;
      if (pk.kind === "heart") game.lives = Math.min(6, game.lives + 1);
      if (def.seconds) game.powerUntil[pk.kind] = game.t + def.seconds;
      game.pickupMsg = { text: `${def.emoji} ${def.label}!`, until: game.t + 1.6 };
      burst(pk.x, pk.y, "#facc15"); sfx("pickup");
    }
  }
  if (!game.bossSpawned && game.x >= game.arenaX) { spawnBoss(); sfx("warn"); }
  if (game.portal && Math.abs(game.x - game.portal.x) < 56) {
    const idx = LEVELS.indexOf(game.level);
    if (selCampaign && idx < LEVELS.length - 1) {
      selLevel = LEVELS[idx + 1];
      startGame({ lives: Math.min(6, game.lives + 1), score: game.score });
      return;
    }
    game.won = true; stopMusic(); sfx("win"); recordResult(); spawnConfetti();
  }

  // Sansa the caped dog always comes to help
  game.sansaMeter = Math.min(100, game.sansaMeter + dt * 1.6);
  game.sansaTimer -= dt;
  if (!game.sansa && game.sansaTimer <= 0) {
    game.sansaTimer = 16 + Math.random() * 16;
    summonSansa(); sfx("bark"); setTimeout(() => sfx("bark"), 190); setTimeout(() => sfx("bark"), 380);
    game.pickupMsg = { text: "🐶 סאנסה מתרסקת על האויבים!", until: game.t + 1.6 };
  }
  if (!game.sansa && game.lives === 1 && !game.sansaRescueUsed && !game.hero.noLose) {
    game.sansaRescueUsed = true;
    summonSansa();
    game.pickupMsg = { text: "🐶 סאנסה באה להציל!", until: game.t + 1.8 };
  }
  updateSansaButton();
  if (game.sansa) {
    game.sansa.x += 520 * dt;
    game.sansa.y = 400 + Math.sin(game.t * 6) * 30; // low swoop: reaches ground enemies (y=470), not just flyers
    for (const e of game.enemies) if (Math.abs(e.x - game.sansa.x) < 70 && Math.abs(e.y - game.sansa.y) < 120) e.hp = 0;
    if (game.sansa.x > game.camX + W + 100) game.sansa = null;
  }

  if (game.ballRain) {
    for (const b of game.ballRain) { b.y += b.vy * dt; if (b.y > GROUND + 30) b.y = GROUND + 30; }
    if (game.ballRain.every(b => b.y >= GROUND + 30)) game.ballRain = null;
  }
  for (const e of game.enemies) {
    if (e.kind === "toy") {
      e.x -= e.speed * dt; e.vy = (e.vy || 0) + 900 * dt; e.y += e.vy * dt;
      if (e.y > GROUND) e.hp = 0;
    } else {
      const dist = Math.abs(e.x - game.x);
      if (!e.aggro && dist < WORLD.aggroRange) e.aggro = true;
      if (e.aggro) {
        const dir = Math.sign(game.x - e.x) || -1;
        if (dist > 44) e.x += dir * e.speed * dt;
        if (e.kind === "space-ranger") {
          // Dive straight at the player and crash into them.
          const dx = game.x - e.x, dy = (game.y - 36) - e.y;
          const len = Math.hypot(dx, dy) || 1;
          e.x += (dx / len) * 300 * dt;
          e.y += (dy / len) * 300 * dt;
        }
      } else {
        // Idle at home: bears dance, others patrol a little.
        e.x = e.homeX + Math.sin(game.t * 0.7 + e.wobble) * 26;
      }
      if (e.kind === "bear") e.y = e.baseY - Math.abs(Math.sin(game.t * 5 + e.wobble)) * 34;
      if (e.kind === "space-ranger" && !e.aggro) e.y = e.baseY - 150 + Math.sin(game.t * 2 + e.wobble) * 18;
    }
    if (Math.abs(e.x - game.x) < 46 && Math.abs(e.y - game.y) < (game.crouch ? 40 : 68)) { e.hp = 0; hurtPlayer(e.kind === "toy" ? "boss" : "enemy"); }
  }

  if (game.boss) {
    const boss = game.boss;
    boss.t += dt;
    boss.throwCd -= dt; boss.summonCd -= dt; boss.attackCd -= dt;
    const homeX = game.worldWidth - 260;
    if (boss.charge > 0) {
      // Eitan charges across the arena on the motorcycle.
      boss.charge -= dt;
      boss.x += boss.chargeDir * 620 * dt;
      if (boss.x < game.arenaX + 90) boss.chargeDir = 1;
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
      if (game.level.id === "ohad") {
        // Power chord: a sound wave rolling on the ground, jump over it.
        game.projectiles.push({ kind: "wave", x: boss.x - 60, y: GROUND - 22, vx: -235, vy: 0 });
        game.pickupMsg = { text: "🎸 אקורד חזק! קפצו!", until: game.t + 1.2 };
      } else if (game.level.id === "eitan") {
        boss.charge = 2.4; boss.chargeDir = -1;
        game.pickupMsg = { text: "🏍️ איתן קופץ עם האופנוע! התכופפו מתחתיו!", until: game.t + 1.4 };
      } else {
        // Raz changes the rules: controls reverse for a few seconds.
        const reversed = game.diff !== DIFFICULTIES.small;
        if (reversed) game.reverseUntil = game.t + 4;
        game.pickupMsg = { text: reversed ? "😂 רז שינה את החוקים! הכיוונים הפוכים!" : "😂 רז ניסה לשנות את החוקים!", until: game.t + 1.6 };
        for (let i = 0; i < 3; i++)
          game.enemies.push({ kind: "toy", emoji: CONSOLES[(game.t * 7 + i) % CONSOLES.length | 0], x: boss.x - 50, y: boss.y - 130, hp: 1, speed: 200 + i * 70, wobble: 0, vy: -260 - i * 60 });
      }
    }
    if (game.level.id === "ohad" && boss.throwCd <= 0) {
      // Solo: music notes fall from above.
      boss.throwCd = 1.7;
      game.projectiles.push({ kind: "note", x: game.x + (Math.random() - 0.5) * 300, y: 40, vx: -30, vy: 0, warnUntil: game.t + 0.55 });
    } else if (game.level.id !== "ohad" && boss.throwCd <= 0) {
      boss.throwCd = 1.9;
      const thrown = game.level.id === "eitan" ? BIKE_GEAR : CONSOLES;
      game.enemies.push({ kind: "toy", emoji: thrown[Math.floor(Math.random() * thrown.length)], x: boss.x - 50, y: boss.y - 120, hp: 1, speed: 260, wobble: 0, vy: -160 });
    }
    if (boss.summonCd <= 0 && boss.hp < boss.maxHp * 0.6) {
      boss.summonCd = 6;
      spawnEnemy(game.level.summon[Math.floor(Math.random() * game.level.summon.length)]);
    }
    if (Math.abs(boss.x - game.x) < 76 && Math.abs(boss.y - game.y) < (game.crouch ? 58 : 104)) hurtPlayer("boss");
  }
  for (const pr of game.projectiles || []) {
    if (pr.warnUntil && game.t < pr.warnUntil) continue;
    if (pr.kind === "note" && pr.vy === 0) pr.vy = 265;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt;
    if (Math.abs(pr.x - game.x) < 42 && Math.abs(pr.y - (game.y - 40)) < 52) { pr.dead = true; hurtPlayer("boss"); }
    if (pr.y > GROUND + 10 || pr.x < game.camX - 80) pr.dead = true;
  }
  if (game.projectiles) game.projectiles = game.projectiles.filter(pr => !pr.dead);

  for (const b of game.bubbles) { b.x += b.vx * dt; b.y += b.vy * dt; }
  for (const b of game.bubbles) {
    for (const e of game.enemies) {
      if (e.hp > 0 && Math.abs(b.x - e.x) < 52 && Math.abs(b.y - (e.y - 44)) < 58) {
        e.hp -= 1; b.dead = true; burst(b.x, b.y, "#7dd3fc"); sfx("hit");
      }
    }
    if (game.boss && Math.abs(b.x - game.boss.x) < 66 && Math.abs(b.y - (game.boss.y - 80)) < 96) {
      b.dead = true; burst(b.x, b.y, "#fda4af");
      if (game.t >= (game.bossHitCd || 0)) { game.boss.hp -= 1; game.bossHitCd = game.t + 0.09; }
      defeatBossIfDead();
    }
  }
  game.bubbles = game.bubbles.filter(b => !b.dead && b.x > game.camX - 60 && b.x < game.camX + W + 60);
  const before = game.enemies.length;
  game.enemies = game.enemies.filter(e => e.hp > 0);
  const killed = before - game.enemies.length;
  if (killed > 0) { game.sansaMeter = Math.min(100, game.sansaMeter + killed * 9); game.kills += killed; game.score += killed * 50; if (hero.healer && game.kills % 6 === 0) game.lives = Math.min(6, game.lives + 1); }

  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.life -= dt; }
  game.particles = game.particles.filter(p => p.life > 0);
}

// ---------- drawing ----------
function drawTemplate(x, y, color, name, scale = 1, emoji = "🦸") {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-26, -96, 52, 96, 24); ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.beginPath(); ctx.arc(0, -112, 24, 0, Math.PI * 2); ctx.fill();
  ctx.font = "30px serif"; ctx.textAlign = "center";
  ctx.fillText(emoji, 0, -46);
  ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui";
  ctx.fillText(name, 0, 24);
  ctx.restore();
}

function draw() {
  const level = game ? game.level : selLevel;
  const camX = game ? game.camX : 0;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, level.sky[0]); grad.addColorStop(1, level.sky[1]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Parallax background layers
  ctx.fillStyle = "rgba(255,255,255,.14)";
  for (let i = 0; i < 10; i++) {
    const bx = ((i * 260 - camX * 0.3) % (W + 260) + W + 260) % (W + 260) - 130;
    ctx.beginPath(); ctx.arc(bx, 120 + (i % 3) * 46, 54, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,.22)";
  for (let i = 0; i < 8; i++) {
    const bx = ((i * 340 - camX * 0.6) % (W + 340) + W + 340) % (W + 340) - 170;
    ctx.fillRect(bx, 300, 150, 176);
  }
  // Themed props per level, scrolling slower than the world.
  const props = level.id === "ohad" ? ["🎸", "🔊", "🎤", "💿", "🎧"]
    : level.id === "eitan" ? ["🏠", "🚦", "🌳", "🛑", "🚗"]
    : ["🧸", "🎈", "🎲", "🪀", "🎁"];
  ctx.font = "54px serif"; ctx.textAlign = "center";
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 430 - camX * 0.45) % (W + 430) + W + 430) % (W + 430) - 120;
    ctx.globalAlpha = 0.55;
    ctx.fillText(props[i % props.length], bx, 252 + (i % 2) * 36);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = level.ground; ctx.fillRect(0, GROUND + 6, W, H - GROUND);
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "bold 20px system-ui"; ctx.textAlign = "center";
  ctx.fillText(level.place, W / 2, 34);
  if (!game) return;

  // Platforms
  for (const pf of game.platforms) {
    const px = pf.x - camX;
    if (px + pf.w < 0 || px > W) continue;
    ctx.fillStyle = "#92400e";
    ctx.beginPath(); ctx.roundRect(px, pf.y, pf.w, 18, 8); ctx.fill();
    ctx.fillStyle = "#f59e0b"; ctx.fillRect(px, pf.y, pf.w, 6);
  }
  // Boss arena marker
  const arenaX = game.arenaX - camX;
  if (arenaX > -40 && arenaX < W + 40 && !game.bossSpawned) {
    ctx.font = "40px serif"; ctx.textAlign = "center";
    ctx.fillText("⚠️", arenaX + 60, GROUND - 130);
    ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui";
    ctx.fillText(`${relationName(game.hero, level)} קרוב!`, arenaX + 60, GROUND - 96);
  }

  for (const pk of game.pickups) {
    if (pk.taken) continue;
    const px2 = pk.x - camX;
    if (px2 < -60 || px2 > W + 60) continue;
    const bob = Math.sin(game.t * 3 + pk.x) * 6;
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px2, pk.y + bob, 25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = "28px serif"; ctx.textAlign = "center";
    ctx.fillText(PICKUPS[pk.kind].emoji, px2, pk.y + bob + 10);
  }

  for (const e of game.enemies) {
    const ex = e.x - camX;
    if (ex < -90 || ex > W + 90) continue;
    if (e.kind === "toy") { ctx.save(); ctx.translate(ex, e.y); ctx.rotate(game.t * 4 + e.wobble); ctx.font = "40px serif"; ctx.textAlign = "center"; ctx.fillText(e.emoji || "🎮", 0, 14); ctx.restore(); continue; }
    const img = sprites[e.kind];
    const size = e.kind === "smurf-biker" ? 92 : 76;
    if (img.complete && img.naturalWidth) ctx.drawImage(img, ex - size / 2, e.y - size, size, size);
    else { ctx.font = "48px serif"; ctx.textAlign = "center"; ctx.fillText("👾", ex, e.y); }
    if (e.aggro) { ctx.font = "20px serif"; ctx.textAlign = "center"; ctx.fillText("❗", ex, e.y - size - 4); }
  }

  if (game.ballRain) {
    ctx.font = "42px serif"; ctx.textAlign = "center";
    for (const b of game.ballRain) ctx.fillText(b.emoji, b.x - camX, b.y);
  }
  if (game.sansa) {
    ctx.save(); ctx.translate(game.sansa.x - camX, game.sansa.y);
    ctx.fillStyle = "#dc2626";
    ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-74, 20); ctx.lineTo(-18, 30); ctx.closePath(); ctx.fill();
    ctx.font = "54px serif"; ctx.textAlign = "center"; ctx.fillText("🐶", 0, 18);
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px system-ui"; ctx.fillText("סאנסה!", 0, 46);
    ctx.restore();
  }

  if (game.boss && !game.won) {
    if (game.level.id === "eitan") {
      ctx.font = "92px serif"; ctx.textAlign = "center";
      ctx.fillText("🏍️", game.boss.x - camX, game.boss.y + 16);
    }
    drawTemplate(game.boss.x - camX, game.boss.y - (game.level.id === "eitan" ? 34 : 0), game.level.bossColor, relationName(game.hero, game.level), 1.35, game.level.id === "eitan" ? "🪖" : "😈");
    ctx.fillStyle = "#000a"; ctx.fillRect(W / 2 - 220, 48, 440, 20);
    ctx.fillStyle = "#ef4444"; ctx.fillRect(W / 2 - 216, 52, 432 * Math.max(0, game.boss.hp / game.boss.maxHp), 12);
    ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui"; ctx.textAlign = "center";
    ctx.fillText(`${relationName(game.hero, game.level)} · ${game.level.bossTitle}`, W / 2, 92);
  }

  if (game.portal) {
    const portalX = game.portal.x - camX;
    ctx.save(); ctx.translate(portalX, GROUND - 84);
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 84, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(34,211,238,.28)";
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = "34px serif"; ctx.textAlign = "center"; ctx.fillText("✨", 0, 12);
    ctx.fillStyle = "#fff"; ctx.font = "bold 16px system-ui";
    ctx.fillText("לשלב הבא", 0, -100);
    ctx.restore();
  }
  const px = game.x - camX;
  if (game.hurtCd <= 0 || Math.floor(game.t * 12) % 2 === 0)
    drawTemplate(px, game.y, game.hero.color, game.hero.name, game.crouch ? 0.5 : 0.74, "🦸");
  if (game.shield) {
    ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, game.y - 46, 46, 0, Math.PI * 2); ctx.stroke();
  }

  for (const pr of game.projectiles || []) {
    ctx.font = pr.kind === "wave" ? "52px serif" : "40px serif";
    ctx.textAlign = "center";
    if (pr.warnUntil && game.t < pr.warnUntil) {
      ctx.fillStyle = "rgba(239,68,68,.5)";
      ctx.beginPath(); ctx.ellipse(pr.x - camX, GROUND + 2, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
    }
    ctx.fillText(pr.kind === "wave" ? "🌊" : "🎵", pr.x - camX, pr.y);
  }
  for (const b of game.bubbles) {
    ctx.fillStyle = "rgba(125,211,252,.45)"; ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x - camX, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  for (const p of game.particles) { ctx.fillStyle = p.color; ctx.fillRect(p.x - camX, p.y, 6, 6); }

  ctx.fillStyle = "#fff"; ctx.font = "bold 22px system-ui"; ctx.textAlign = "right";
  ctx.fillText(`ניקוד ${game.score}`, W - 16, 34);
  ctx.textAlign = "left";
  ctx.fillText("❤️".repeat(Math.max(0, game.lives)), 16, 34);
  const activePowers = Object.entries(game.powerUntil).filter(([, until]) => game.t < until);
  if (activePowers.length) {
    ctx.font = "bold 17px system-ui";
    ctx.fillText(activePowers.map(([k, until]) => `${PICKUPS[k].emoji} ${Math.ceil(until - game.t)}`).join("  "), 16, 62);
  }
  if (game.pickupMsg && game.t < game.pickupMsg.until) {
    ctx.textAlign = "center"; ctx.font = "bold 30px system-ui"; ctx.fillStyle = "#facc15";
    ctx.fillText(game.pickupMsg.text, W / 2, 130);
    ctx.fillStyle = "#fff";
  }
  if (devGod) {
    ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#facc15";
    ctx.fillText("🛠️ מצב מפתח: חסינות פועלת", W / 2, H - 52);
    ctx.fillStyle = "#fff";
  }
  if (!game.bossSpawned) {
    // Progress bar toward the boss
    const prog = Math.min(1, game.x / game.arenaX);
    ctx.fillStyle = "#000a"; ctx.fillRect(W / 2 - 180, H - 30, 360, 14);
    ctx.fillStyle = "#22c55e"; ctx.fillRect(W / 2 - 177, H - 27, 354 * prog, 8);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 15px system-ui";
    ctx.fillText(`מתקדמים אל ${relationName(game.hero, game.level)} ➡`, W / 2, H - 38);
  }

  if (game.over || game.won) {
    ctx.fillStyle = "rgba(8,6,30,.94)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.font = "bold 46px system-ui";
    ctx.fillText(game.won
      ? (LEVELS.indexOf(game.level) === LEVELS.length - 1 && selCampaign
        ? `🏆 ניצחתם במשחק! הילדים ניצחו את ${relationName(game.hero, game.level)}!`
        : `🎉 הילדים ניצחו את ${relationName(game.hero, game.level)}!`)
      : "אוי, נגמרו הלבבות", W / 2, 220);
    if (game.won) {
      const stars = game.lives >= 4 ? 3 : game.lives >= 2 ? 2 : 1;
      ctx.font = "52px system-ui";
      ctx.fillText("⭐".repeat(stars) + "☆".repeat(3 - stars), W / 2, 292);
      ctx.font = "64px system-ui";
      ctx.fillText("🐶🦸", W / 2, 150);
    }
    ctx.font = "24px system-ui";
    ctx.fillText(`הניקוד: ${game.score}${game.newRecord ? "  🎉 שיא חדש!" : `  ·  השיא: ${save.best}`}`, W / 2, game.won ? 340 : 272);
    ctx.fillText("לחצו כדי לחזור לתפריט", W / 2, game.won ? 386 : 330);
    if (game.confetti) for (const c of game.confetti) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.color; ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
  }
}

document.addEventListener("contextmenu", e => { if (e.target.closest("#stage")) e.preventDefault(); });
document.addEventListener("selectstart", e => { if (e.target.closest("#stage")) e.preventDefault(); });
canvas.addEventListener("pointerdown", () => {
  if (game && (game.over || game.won)) {
    game = null; menu.style.display = "block";
    document.getElementById("sansaBtn").style.display = "none";
    buildMenu();
  }
});
window.addEventListener("keydown", e => { keys.add(e.key); if (e.key === " ") e.preventDefault(); });
window.addEventListener("keyup", e => keys.delete(e.key));
for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick"])
  document.addEventListener(ev, e => { if (e.target.closest("#stage")) e.preventDefault(); }, { passive: false });
// Lock scrolling/zoom during play, but never inside the menu: in portrait
// the menu is taller than the stage and must stay scrollable to reach Play.
document.getElementById("stage").addEventListener("touchmove", e => {
  if (!e.target.closest("#menu")) e.preventDefault();
}, { passive: false });
// iOS ignores user-scalable=no: block pinch and double-tap zoom ourselves.
document.addEventListener("touchstart", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.getElementById("stage").addEventListener("touchend", e => {
  const now = Date.now();
  // Exempt the menu so a quick hero-then-Play tap still generates its click.
  if (now - lastTouchEnd < 350 && !e.target.closest("#menu")) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });

// Call-of-Duty style aim stick: drag the knob to aim, holding it fires.
{
  const stick = document.getElementById("aimStick");
  const knob = document.getElementById("aimKnob");
  let activeId = null;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  const handle = e => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 10, len = Math.hypot(dx, dy) || 1;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    setKnob(dx, dy);
    touch.aimX = dx / max; touch.aimY = dy / max;
    touch.aiming = len > 12;
    touch.fire = len > 18;
  };
  stick.addEventListener("pointerdown", e => { e.preventDefault(); activeId = e.pointerId; stick.setPointerCapture(activeId); handle(e); });
  stick.addEventListener("pointermove", e => { if (e.pointerId === activeId) handle(e); });
  const end = e => { if (e.pointerId !== activeId) return; activeId = null; touch.fire = false; touch.aiming = false; setKnob(0, 0); };
  stick.addEventListener("pointerup", end);
  stick.addEventListener("pointercancel", end);
}
// MapleStory-style movement stick (left): left/right move, up jumps (🦘), down crouches.
{
  const stick = document.getElementById("moveStick");
  const knob = document.getElementById("moveKnob");
  let activeId = null;
  const handle = e => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 10, len = Math.hypot(dx, dy) || 1;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    touch.left = dx < -14; touch.right = dx > 14;
    touch.jump = dy < -22; touch.down = dy > 22;
  };
  stick.addEventListener("pointerdown", e => { e.preventDefault(); activeId = e.pointerId; stick.setPointerCapture(activeId); handle(e); });
  stick.addEventListener("pointermove", e => { if (e.pointerId === activeId) handle(e); });
  const end = e => { if (e.pointerId !== activeId) return; activeId = null; touch.left = touch.right = touch.jump = touch.down = false; knob.style.transform = ""; };
  stick.addEventListener("pointerup", end);
  stick.addEventListener("pointercancel", end);
}
for (const [id, key] of [["btnDash", "dash"]]) {
  const el = document.getElementById(id);
  el.addEventListener("pointerdown", e => { e.preventDefault(); touch[key] = true; });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => touch[key] = false);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
