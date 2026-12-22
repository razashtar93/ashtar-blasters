// Composition root: wires modules together. No game rules live here.
import { HEROES, MISSIONS } from "./config.js?v=1.0.0";
import { state } from "./state.js?v=1.0.0";
import { loadStorage, recordResult } from "./storage.js?v=1.0.0";
import { unlockAudio, stopMusic, refreshMusicSetting } from "./audio.js?v=1.0.0";
import { initInput, lockPointer, unlockPointer, consumeFrame, input } from "./input.js?v=1.0.0";
import { createEngine } from "./engine.js?v=1.0.0";
import * as ui from "./ui.js?v=1.0.0";

loadStorage(); // before any menu code reads progress/settings

const canvas = document.getElementById("game");
let carryScore = 0;

const engine = createEngine(canvas, {
  hud: g => ui.hud(g),
  banner: ui.banner,
  hitMarker: ui.hitMarker,
  pause: () => { if (state.screen === "playing") { ui.showScreen("paused"); unlockPointer(); } },
  end: (g, won) => {
    unlockPointer();
    recordResult(g.score, won, state.missionIndex);
    carryScore = won && state.campaign ? g.score : 0;
    ui.endScreen(g, won, state.missionIndex < MISSIONS.length - 1);
  },
  frameDone: consumeFrame,
});

function play() {
  unlockAudio();
  if (!state.campaign) carryScore = 0;
  ui.showScreen("playing");
  engine.startMission(HEROES[state.heroIndex], MISSIONS[state.missionIndex], state.difficulty, carryScore);
  lockPointer(canvas);
}
ui.initUI({
  play,
  resume: () => { ui.showScreen("playing"); lockPointer(canvas); },
  toMenu: () => { stopMusic(); unlockPointer(); carryScore = 0; ui.showScreen("menu");

// QA hooks: ?autoplay=1 starts a mission, &boss=1 jumps to the boss,
// &win=1 / &lose=1 show end screens. Used by headless screenshot checks.
const qa = new URLSearchParams(location.search);
if (qa.has("autoplay") || qa.has("boss") || qa.has("win") || qa.has("lose")) {
  state.progress.unlocked = MISSIONS.length - 1;
  if (qa.has("mission")) state.missionIndex = Number(qa.get("mission")) || 0;
  play();
  if (qa.has("boss")) engine.devJumpToBoss();
  if (qa.has("win")) engine.devWin();
  if (qa.has("lose")) engine.devLose();
} },
  next: () => {
    state.missionIndex = Math.min(MISSIONS.length - 1, state.missionIndex + 1);
    play();
  },
  fullscreen: () => {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  },
  settingsChanged: refreshMusicSetting,
  dev: action => {
    if (action === "boss") { document.getElementById("settings").hidden = true; play(); engine.devJumpToBoss(); }
    if (action === "win") { document.getElementById("settings").hidden = true; play(); engine.devWin(); }
    if (action === "lose") { document.getElementById("settings").hidden = true; play(); engine.devLose(); }
    if (action === "sansa") { document.getElementById("settings").hidden = true; play(); engine.devSansa(); }
    if (action === "god") { state.dev.god = !state.dev.god; ui.banner(state.dev.god ? "🛡️ מצב אלוהים פעיל" : "מצב אלוהים כבוי", ""); }
    if (action === "unlock") { state.progress.unlocked = MISSIONS.length - 1; ui.buildMenu(); }
  },
});
initInput(canvas, {
  stick: ui.els.stick, knob: ui.els.knob, look: ui.els.look, fire: ui.els.fire,
  jump: ui.els.jump, reload: ui.els.reload, weapon: ui.els.weapon,
  sansa: ui.els.sansaBtn, pause: ui.els.pauseBtn,
});
canvas.addEventListener("click", () => {
  if (state.screen === "playing" && !input.locked) lockPointer(canvas);
});
ui.showScreen("menu");

// QA hooks: ?autoplay=1 starts a mission, &boss=1 jumps to the boss,
// &win=1 / &lose=1 show end screens. Used by headless screenshot checks.
const qa = new URLSearchParams(location.search);
if (qa.has("autoplay") || qa.has("boss") || qa.has("win") || qa.has("lose")) {
  state.progress.unlocked = MISSIONS.length - 1;
  if (qa.has("mission")) state.missionIndex = Number(qa.get("mission")) || 0;
  play();
  if (qa.has("boss")) engine.devJumpToBoss();
  if (qa.has("win")) engine.devWin();
  if (qa.has("lose")) engine.devLose();
}
