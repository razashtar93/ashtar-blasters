// Composition root: wires storage, UI, input and engine; runs the frame loop.
import { MISSIONS, VERSION } from './config.js?v=1.0.1';
import { difficultyById, starsFor, nextMission } from './logic.js?v=1.0.1';
import { state } from './state.js?v=1.0.1';
import { loadSave, saveSave } from './storage.js?v=1.0.1';
import { initAudio, stopMusic, resumeMusic } from './audio.js?v=1.0.1';
import { initInput, input, resetInput } from './input.js?v=1.0.1';
import { createEngine } from './engine.js?v=1.0.1';
import * as ui from './ui.js?v=1.0.1';

// Saved progress/settings load before any menu code reads them.
const save = loadSave();
state.progress = save.progress;
state.settings = save.settings;
state.difficultyId = save.difficultyId;

const canvas = document.getElementById('game');
let lastStats = null;

const engine = createEngine(canvas, {
  onBanner: (t, s) => ui.banner(t, s),
  onObjective: () => {},
  onHitmarker: (kill, head) => ui.hitmarker(kill, head),
  onEnd: (win, stats) => {
    resetInput();
    document.exitPointerLock?.();
    const stars = starsFor(stats.hpFraction);
    let newBest = false;
    if (win) {
      state.progress.wins++;
      state.progress.unlocked = Math.max(
        state.progress.unlocked,
        Math.min(MISSIONS.length - 1, stats.missionIndex + 1));
      if (stats.score > state.progress.best) {
        state.progress.best = stats.score; newBest = true;
      }
    }
    saveSave(state);
    lastStats = { ...stats, stars, newBest };
    const hasNext = win && state.campaign &&
      nextMission(stats.missionIndex, MISSIONS.length) >= 0;
    ui.showEnd(win, lastStats, hasNext);
  },
});

function syncTouchUi() {
  document.getElementById('touchUI').hidden =
    !(state.screen === 'playing' && input.touchMode);
}

function play() {
  initAudio(state.settings);
  resetInput();
  ui.show('playing');
  syncTouchUi();
  engine.start(state.missionIndex, difficultyById(state.difficultyId), state.settings);
  if (!input.touchMode) engine.requestLock();
}

function pauseGame() {
  if (state.screen !== 'playing') return;
  resetInput();
  stopMusic();
  document.exitPointerLock?.();
  ui.show('paused');
  syncTouchUi();
}

ui.initUi({
  play,
  resume() {
    resumeMusic();
    ui.show('playing');
    syncTouchUi();
    if (!input.touchMode) engine.requestLock();
  },
  quitToMenu() {
    resetInput();
    engine.stop();
    ui.show('menu');
    syncTouchUi();
  },
  nextMission() {
    const next = nextMission(state.missionIndex, MISSIONS.length);
    if (next >= 0) { state.missionIndex = next; play(); }
  },
  settingsChanged() { saveSave(state); },
  fullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.().catch(() => {});
  },
  dev(kind) {
    if (state.screen === 'settings') ui.show('playing');
    syncTouchUi();
    if (kind === 'skip') engine.dev.skipObjective();
    if (kind === 'boss') { state.missionIndex = 2; play(); engine.dev.boss(); }
    if (kind === 'win') engine.dev.win();
    if (kind === 'god') engine.dev.god();
  },
});

initInput({
  canvas,
  stick: document.getElementById('stick'),
  knob: document.getElementById('knob'),
  look: document.getElementById('lookArea'),
  buttons: {
    fire: document.getElementById('fireBtn'),
    jump: document.getElementById('jumpBtn'),
    reload: document.getElementById('reloadBtn'),
    weapon: document.getElementById('weaponBtn'),
    emp: document.getElementById('empBtn'),
    pause: document.getElementById('pauseBtn'),
  },
}, {
  jump: () => engine.jump(),
  reload: () => engine.reload(),
  emp: () => engine.emp(),
  weapon: (i) => engine.weapon(i),
  cycleWeapon: () => engine.cycleWeapon(),
  pause: () => { if (state.screen === 'playing') pauseGame(); },
  requestLock: () => { if (state.screen === 'playing') engine.requestLock(); },
  onTouchMode: syncTouchUi,
});

// Switching apps / taking a call mid-fight pauses instead of resuming live.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state.screen === 'playing' && !input.touchMode) {
    pauseGame();
  }
});

ui.show('menu');

// QA entry points for headless screenshots: ?qa=game|boss|win&touch=1
const params = new URLSearchParams(location.search);
if (params.get('touch') === '1') input.touchMode = true;
const qa = params.get('qa');
if (qa === 'game' || qa === 'boss' || qa === 'win' || qa === 'sim') {
  if (qa === 'boss') state.missionIndex = 2;
  play();
  if (qa === 'boss') engine.dev.boss();
  if (qa === 'win') engine.dev.win();
  if (qa === 'sim') { input.moveZ = -1; input.firing = true; }
  syncTouchUi();
}
window.__neon = { engine, state, version: VERSION };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.screen === 'playing') {
    engine.update(dt);
    ui.updateHud(engine.hud());
  } else if (state.screen === 'won' || state.screen === 'lost') {
    engine.update(0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
