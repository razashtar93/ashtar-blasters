// UI: the DOM side of the game — hero/level/difficulty menu,
// settings modal (including the dev-mode panel), fullscreen button
// and the hidden ball-rain button. Canvas drawing lives in render.js;
// gameplay rules live in engine.js. Functions that need engine or
// audio behavior receive it as injected dependencies from main.js,
// which keeps this module free of import cycles.
import { HEROES, LEVELS, DIFFICULTIES, MODES, relationName } from "./config.js?v=2.1.0";
import { state, W } from "./state.js?v=2.1.0";
import { save, settings, saveSetting } from "./storage.js?v=2.1.0";

export function buildMenu() {
  const heroesEl = document.getElementById("heroes");
  heroesEl.innerHTML = "";
  for (const hero of HEROES) {
    const b = document.createElement("button");
    b.className = "card" + (hero === state.selHero ? " sel" : "");
    b.style.background = hero.color + "33";
    b.style.color = "#fff";
    b.innerHTML = `<img class="heroImg" src="./${hero.sprite}?v=2.1.0" alt="" onerror="this.outerHTML='<span style=font-size:30px>🦸</span>'"><br>${hero.name} · ${hero.age}<small>${hero.title} · ${hero.ability}</small>`;
    b.onclick = () => { state.selHero = hero; buildMenu(); };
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
    cont.textContent = `⏩ המשיכו מ${relationName(state.selHero, LEVELS[save.unlocked])}`;
    cont.onclick = () => { state.selCampaign = true; state.selLevel = LEVELS[save.unlocked]; buildMenu(); };
    levelsEl.appendChild(cont);
  }
  const campaignBtn = document.createElement("button");
  campaignBtn.className = "pill" + (state.selCampaign ? " sel" : "");
  campaignBtn.textContent = `🎮 משחק מלא: ${LEVELS.map(l => relationName(state.selHero, l)).join(" ← ")}`;
  campaignBtn.onclick = () => { state.selCampaign = true; state.selLevel = LEVELS[0]; buildMenu(); };
  levelsEl.appendChild(campaignBtn);
  LEVELS.forEach((level, i) => {
    const b = document.createElement("button");
    b.className = "pill" + (!state.selCampaign && level === state.selLevel ? " sel" : "");
    b.textContent = `רק שלב ${i + 1}: ${relationName(state.selHero, level)}`;
    b.onclick = () => { state.selCampaign = false; state.selLevel = level; buildMenu(); };
    levelsEl.appendChild(b);
  });
  const diffsEl = document.getElementById("diffs");
  diffsEl.innerHTML = "";
  for (const [key, diff] of Object.entries(DIFFICULTIES)) {
    const b = document.createElement("button");
    b.className = "pill" + (key === state.selDiff ? " sel" : "");
    b.textContent = diff.label;
    b.onclick = () => { state.selDiff = key; buildMenu(); };
    diffsEl.appendChild(b);
  }
  const modesEl = document.getElementById("modes");
  modesEl.innerHTML = "";
  for (const [key, mode] of Object.entries(MODES)) {
    const b = document.createElement("button");
    b.className = "pill" + (key === state.selMode ? " sel" : "");
    b.textContent = state.selDiff === "small" && key === "regular" ? mode.label + " (קטנים: תמיד מקוצר)" : mode.label;
    b.onclick = () => { state.selMode = key; buildMenu(); };
    modesEl.appendChild(b);
  }
}

function refreshSettings() {
  document.getElementById("setSound").textContent = settings.sound ? "🔊 אפקטים: פועל" : "🔇 אפקטים: כבוי";
  document.getElementById("setMusic").textContent = settings.music ? "🎵 מוזיקה: פועל" : "🎵 מוזיקה: כבוי";
  document.getElementById("setVibrate").textContent = settings.vibrate ? "📳 רטט: פועל" : "📳 רטט: כבוי";
}

// Wire the settings modal and dev-mode panel. `deps` provides the
// audio and engine actions the buttons trigger.
export function initSettings({ sfx, startMusic, stopMusic, unlockAudio, spawnConfetti }) {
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
  document.getElementById("setMusic").onclick = () => { settings.music = !settings.music; saveSetting("music", settings.music); refreshSettings(); if (!settings.music) stopMusic(); else if (state.game && !state.game.won && !state.game.over) startMusic(state.game.level); };
  document.getElementById("setVibrate").onclick = () => { settings.vibrate = !settings.vibrate; saveSetting("vibrate", settings.vibrate); refreshSettings(); };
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
    if (state.game) { state.game.x = state.game.arenaX + 40; }
  };
  document.getElementById("devWin").onclick = () => {
    document.getElementById("settingsModal").style.display = "none";
    document.getElementById("play").click();
    if (state.game) { state.game.score = 1234; state.game.won = true; stopMusic(); spawnConfetti(); }
  };
  document.getElementById("devLose").onclick = () => {
    document.getElementById("settingsModal").style.display = "none";
    document.getElementById("play").click();
    if (state.game) { state.game.score = 555; state.game.over = true; stopMusic(); }
  };
  document.getElementById("devGod").onclick = e => {
    state.devGod = !state.devGod;
    e.currentTarget.textContent = state.devGod ? "🛡️ חסינות: פועל" : "🛡️ חסינות";
  };
  document.getElementById("devSansa").onclick = e => {
    if (state.game) { state.game.sansaMeter = 100; updateSansaButton(); }
    else { state.devSansaPending = true; e.currentTarget.textContent = "⚽ מד כדורים: מלא במשחק הבא ✓"; }
  };
  document.getElementById("testSound").onclick = () => { unlockAudio(); sfx("win"); };
  window.addEventListener("pointerdown", unlockAudio);
  window.addEventListener("touchend", unlockAudio);
}

// Fullscreen toggle with a CSS fallback (iPhone Safari has no
// element fullscreen; true fullscreen there needs Add to Home Screen).
export function initFullscreenButton() {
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
}

// The hidden ball-rain button: revealed only when its meter is full.
// Pressing it rains sports balls, clearing on-screen enemies and
// dealing heavy boss damage (it can land the finishing blow).
let sansaBtn = null;
export function updateSansaButton() {
  if (!state.game) return;
  sansaBtn = sansaBtn || document.getElementById("sansaBtn");
  const ready = state.game.sansaMeter >= 100;
  sansaBtn.style.display = ready && !state.game.won && !state.game.over ? "block" : "none";
  sansaBtn.classList.toggle("ready", ready);
}
export function initBallRainButton({ sfx, defeatBossIfDead }) {
  const sansaBtn = document.getElementById("sansaBtn");
  const BALLS = ["⚽", "🏀", "🎾", "🏐", "⚾", "🎱"];
  sansaBtn.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (state.game && state.game.sansaMeter >= 100) {
      state.game.sansaMeter = 0;
      state.game.ballRain = Array.from({ length: 36 }, (_, i) => ({
        x: state.game.camX + Math.random() * W, y: -40 - Math.random() * 320,
        vy: 420 + Math.random() * 260, emoji: BALLS[i % BALLS.length],
      }));
      for (const en of state.game.enemies) if (en.x > state.game.camX - 40 && en.x < state.game.camX + W + 40) en.hp = 0;
      if (state.game.boss) state.game.boss.hp -= 18;
      state.game.pickupMsg = { text: "⚽ גשם כדורים!", until: state.game.t + 1.6 }; sfx("win");
      defeatBossIfDead(); // ball rain can be the finishing blow
      updateSansaButton();
    }
  });
}
