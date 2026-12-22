// Hebrew menus + HUD (DOM). Receives callbacks injected by main.js;
// never imports the engine.
import { HEROES, MISSIONS, DIFFICULTIES, WEAPONS, VERSION, relationName } from "./config.js?v=1.0.0";
import { starsFor } from "./logic.js?v=1.0.0";
import { state } from "./state.js?v=1.0.0";
import { saveStorage } from "./storage.js?v=1.0.0";

const $ = id => document.getElementById(id);
export const els = {};
let cb = {}, lastHud = "";

export function initUI(callbacks) {
  cb = callbacks;
  for (const id of ["menu", "hud", "pause", "end", "heroes", "missions", "diffs", "play", "banner",
    "bannerTitle", "bannerSub", "hpFill", "hpText", "shieldFill", "ammo", "weaponName", "score",
    "wave", "bossBar", "bossFill", "bossName", "crosshair", "hitmark", "vignette", "sansaBtn",
    "sansaFill", "stick", "knob", "look", "fire", "jump", "reload", "weapon", "pauseBtn",
    "endTitle", "endText", "endStars", "nextBtn", "againBtn", "menuBtn", "resumeBtn", "quitBtn",
    "settingsBtn", "settings", "settingsClose", "musicTgl", "sfxTgl", "sens", "bestLine", "version",
    "campaignTgl", "devBtns", "fsBtn", "touchUI"])
    els[id] = $(id);
  els.version.textContent = `גרסה ${VERSION} · FPS`;
  buildMenu();
  els.play.onclick = () => cb.play();
  els.resumeBtn.onclick = () => cb.resume();
  els.quitBtn.onclick = () => cb.toMenu();
  els.menuBtn.onclick = () => cb.toMenu();
  els.againBtn.onclick = () => cb.play();
  els.nextBtn.onclick = () => cb.next();
  els.settingsBtn.onclick = () => { els.settings.hidden = false; syncSettings(); };
  els.settingsClose.onclick = () => { els.settings.hidden = true; };
  els.fsBtn.onclick = () => cb.fullscreen();
  els.musicTgl.onchange = e => { state.settings.music = e.target.checked; saveStorage(); cb.settingsChanged(); };
  els.sfxTgl.onchange = e => { state.settings.sfx = e.target.checked; saveStorage(); };
  els.sens.oninput = e => { state.settings.sensitivity = Number(e.target.value); saveStorage(); };
  els.campaignTgl.onchange = e => { state.campaign = e.target.checked; };
  els.devBtns.querySelectorAll("button").forEach(b => b.onclick = () => cb.dev(b.dataset.dev));
}
function syncSettings() {
  els.musicTgl.checked = state.settings.music;
  els.sfxTgl.checked = state.settings.sfx;
  els.sens.value = state.settings.sensitivity;
}
export function buildMenu() {
  els.heroes.innerHTML = ""; els.missions.innerHTML = ""; els.diffs.innerHTML = "";
  HEROES.forEach((h, i) => {
    const b = document.createElement("button");
    b.className = "card" + (i === state.heroIndex ? " sel" : "");
    b.style.background = `#${h.color.toString(16).padStart(6, "0")}`;
    b.innerHTML = `${h.name}<small>${h.title} · ${h.perk}</small>`;
    b.onclick = () => { state.heroIndex = i; buildMenu(); };
    els.heroes.appendChild(b);
  });
  const hero = HEROES[state.heroIndex];
  MISSIONS.forEach((m, i) => {
    const locked = i > state.progress.unlocked && !state.dev.god;
    const b = document.createElement("button");
    b.className = "card mission" + (i === state.missionIndex ? " sel" : "");
    b.disabled = locked;
    b.innerHTML = `${locked ? "🔒 " : ""}משימה ${i + 1}: ${relationName(hero, m)}<small>${m.place}</small>`;
    b.onclick = () => { state.missionIndex = i; state.campaign = false; els.campaignTgl.checked = false; buildMenu(); };
    els.missions.appendChild(b);
  });
  Object.entries(DIFFICULTIES).forEach(([key, d]) => {
    const b = document.createElement("button");
    b.className = "pill" + (key === state.difficulty ? " sel" : "");
    b.textContent = d.label;
    b.onclick = () => { state.difficulty = key; buildMenu(); };
    els.diffs.appendChild(b);
  });
  els.bestLine.textContent = state.progress.best
    ? `🏆 שיא: ${state.progress.best} · ניצחונות: ${state.progress.wins}` : "";
}
export function showScreen(name) {
  state.screen = name;
  els.menu.hidden = name !== "menu";
  els.pause.hidden = name !== "paused";
  els.end.hidden = !(name === "won" || name === "lost");
  const inGame = name === "playing" || name === "paused";
  els.hud.hidden = !inGame;
  els.touchUI.hidden = name !== "playing";
  if (name === "menu") buildMenu();
}
let bannerTimer = 0;
export function banner(title, sub = "") {
  els.bannerTitle.textContent = title; els.bannerSub.textContent = sub;
  els.banner.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.banner.classList.remove("show"), 2600);
}
export function hitMarker(headshot) {
  els.hitmark.textContent = headshot ? "💥" : "✕";
  els.hitmark.classList.remove("pop"); void els.hitmark.offsetWidth;
  els.hitmark.classList.add("pop");
}
export function hud(g) {
  if (!g) return;
  const p = g.player, w = WEAPONS[p.weapon];
  const key = [Math.ceil(p.hp), Math.ceil(p.shield), p.ammo, p.weapon, g.score, g.wave,
    g.boss ? Math.ceil(g.boss.hp) : -1, Math.round(g.sansaMeter), p.reloadT > 0, p.hurtT > 0].join("|");
  if (key === lastHud) return;
  lastHud = key;
  els.hpFill.style.width = `${Math.max(0, p.hp / p.maxHp * 100)}%`;
  els.hpFill.style.background = p.hp < p.maxHp * 0.3 ? "#ef4444" : "#22c55e";
  els.hpText.textContent = `${Math.ceil(p.hp)}`;
  els.shieldFill.style.width = `${Math.min(100, p.shield)}%`;
  els.ammo.textContent = p.reloadT > 0 ? "טוען…" : `${p.ammo} / ${w.mag}`;
  els.weaponName.textContent = `${w.icon} ${w.name}`;
  els.score.textContent = `ניקוד ${g.score}`;
  els.wave.textContent = g.boss ? "בוס!" : `גל ${Math.min(g.wave + 1, g.mission.waves.length)}/${g.mission.waves.length} · נשארו ${g.enemies.length}`;
  els.bossBar.hidden = !g.boss;
  if (g.boss) {
    els.bossName.textContent = `${relationName(g.hero, g.mission)} · ${g.mission.bossTitle}`;
    els.bossFill.style.width = `${Math.max(0, g.boss.hp / g.boss.maxHp * 100)}%`;
  }
  els.sansaFill.style.width = `${g.sansaMeter}%`;
  els.sansaBtn.classList.toggle("ready", g.sansaMeter >= 100);
  els.vignette.style.opacity = p.hurtT > 0 ? 0.55 : (p.hp < p.maxHp * 0.3 ? 0.3 : 0);
}
export function endScreen(g, won, hasNext) {
  showScreen(won ? "won" : "lost");
  els.endTitle.textContent = won
    ? (g.mission.id === "raz" ? "🏆 ניצחתם במשחק! הילדים ניצחו את דוד רז!" : `🎉 ניצחתם את ${relationName(g.hero, g.mission)}!`)
    : "💫 הבועות נגמרו… נסו שוב!";
  els.endStars.textContent = won ? "⭐".repeat(starsFor(g.player.hp, g.player.maxHp)) : "";
  els.endText.textContent = `ניקוד ${g.score} · חיסולים ${g.kills} · שיא ${state.progress.best}`;
  els.nextBtn.hidden = !(won && hasNext);
}
