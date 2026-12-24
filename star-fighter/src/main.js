// Composition root: wires sim, world, input, audio and UI; runs the loop.
// Owns screen flow, pause-on-interruption and zone-transition fades.
import { createSim, stepSim, jumpToPhase, continueFreeFlight } from './sim.js?v=1.1.0';
import { createWorld } from './world.js?v=1.1.0';
import { initInput, input, clearInput } from './input.js?v=1.1.0';
import { initUi, showScreen, updateHud, showBanner, showEnd, setBestLine } from './ui.js?v=1.1.0';
import { initAudio, sfx, startMusic, stopMusic, pauseMusic, resumeMusic, applyMusicSetting } from './audio.js?v=1.1.0';
import { state } from './state.js?v=1.1.0';
import { loadSave, saveSave } from './storage.js?v=1.1.0';
import { PLAYER } from './config.js?v=1.1.0';

const saved = loadSave();
state.settings = saved.settings;
state.progress = saved.progress;

let sim = createSim();
const world = createWorld(document.getElementById('game'));
world.setQuality(state.settings.quality);
world.resize();
setBestLine(state.progress);

let lastTime = performance.now();
let menuTime = 0;
let fade = 0;          // 0..1 white fade for zone transitions
let fadeDir = 0;
let fpsAccum = 0, fpsFrames = 0, qualityDropped = false;

function vibrate(pattern) {
  if (state.settings.vibration) navigator.vibrate?.(pattern);
}

function startGame() {
  initAudio(state.settings);
  sim = createSim();
  sim.invincible = devInvincible;
  state.screen = 'playing';
  showScreen('playing');
  world.snapCamera(sim);
  showBanner('Clear the asteroid belt', 'Destroy the rogue drones hiding in the belt.');
  startMusic();
  sfx.objective();
}

function endGame() {
  state.screen = sim.over;
  if (sim.score > state.progress.best) state.progress.best = sim.score;
  if (sim.over === 'victory') state.progress.wins += 1;
  saveSave(state);
  setBestLine(state.progress);
  showEnd(sim, state.progress);
  showScreen(state.screen);
  clearInput();
  if (sim.over === 'victory') sfx.win(); else sfx.lose();
}

function pauseGame() {
  if (state.screen !== 'playing') return;
  state.screen = 'paused';
  showScreen('paused');
  clearInput();
  pauseMusic();
}

function resumeGame() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  showScreen('playing');
  resumeMusic();
  lastTime = performance.now();
}

function quitToMenu() {
  state.screen = 'menu';
  sim = createSim();
  sim.invincible = devInvincible;
  showScreen('menu');
  clearInput();
  stopMusic();
}

let devInvincible = false;
const actions = {
  play: startGame,
  pause: pauseGame,
  resume: resumeGame,
  restart: startGame,
  quitToMenu,
  freeFlight() {
    continueFreeFlight(sim);
    state.screen = 'playing';
    showScreen('playing');
    world.snapCamera(sim);
    startMusic();
  },
  ui: () => { initAudio(state.settings); sfx.ui(); },
  settingsChanged() {
    saveSave(state);
    world.setQuality(state.settings.quality);
    applyMusicSetting();
  },
  devJump(where) {
    initAudio(state.settings);
    document.getElementById('settingsOverlay').hidden = true;
    if (where === 'planet') jumpToPhase(sim, 2);
    else jumpToPhase(sim, 4);
    state.screen = 'playing';
    showScreen('playing');
    world.snapCamera(sim);
    startMusic();
  },
  devEnd(kind) {
    document.getElementById('settingsOverlay').hidden = true;
    if (kind === 'victory') {
      sim.score = Math.max(sim.score, 4200);
      sim.over = 'victory';
    } else {
      sim.player.hull = 0;
      sim.over = 'defeat';
    }
    endGame();
  },
  devInvincible() {
    devInvincible = !devInvincible;
    sim.invincible = devInvincible;
    return devInvincible;
  },
  devRepair() {
    sim.player.hull = PLAYER.hull;
    sim.player.shield = PLAYER.shield;
    sfx.objective();
  },
};

initUi(actions, state.settings);
initInput({ onPause: () => (state.screen === 'playing' ? pauseGame() : resumeGame()) });
showScreen('menu');

// Phone interruptions: hidden tab / lost focus pauses game and music;
// a cancelled touch clears held input (handled in input.js).
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
window.addEventListener('blur', () => pauseGame());
window.addEventListener('resize', () => world.resize());
window.addEventListener('orientationchange', () => setTimeout(() => world.resize(), 60));
document.addEventListener('contextmenu', (e) => {
  if (state.screen === 'playing') e.preventDefault();
});
document.addEventListener('gesturestart', (e) => e.preventDefault());

function handleSimEvents() {
  const events = sim.events.splice(0, sim.events.length);
  world.handleEvents(events);
  for (const ev of events) {
    switch (ev.type) {
      case 'laser': sfx.laser(); break;
      case 'enemyFire': sfx.enemyFire(); break;
      case 'hit': sfx.hit(); break;
      case 'lock': sfx.lock(); break;
      case 'noLock': sfx.noLock(); break;
      case 'missile': sfx.missile(); vibrate(25); break;
      case 'explosion': sfx.explosion(ev.big); vibrate(ev.big ? [60, 40, 90] : 35); break;
      case 'playerHit': sfx.playerHit(); vibrate(45); break;
      case 'crash': sfx.crash(); vibrate([50, 30, 50]); break;
      case 'objective': sfx.objective(); break;
      case 'banner': showBanner(ev.title, ev.detail); break;
      case 'zone':
        sfx.gate();
        fade = 1; fadeDir = -1;
        world.snapCamera(sim);
        break;
      case 'victory': case 'defeat': endGame(); break;
      default: break;
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.screen === 'menu') {
    menuTime += dt;
    world.renderMenu(sim, menuTime);
    return;
  }
  if (state.screen === 'paused') return; // frozen frame behind the panel

  if (state.screen === 'playing') {
    stepSim(sim, input, dt);
    input.missile = false; // edge-triggered
    handleSimEvents();
    updateHud(sim, world);
    // Auto quality: if the phone struggles, drop pixel ratio once.
    if (state.settings.quality === 'auto' && !qualityDropped) {
      fpsAccum += dt; fpsFrames += 1;
      if (fpsAccum >= 3) {
        const fps = fpsFrames / fpsAccum;
        if (fps < 42) { world.setQuality('low'); qualityDropped = true; }
        fpsAccum = 0; fpsFrames = 0;
      }
    }
  }
  world.render(sim, dt, input.boost && state.screen === 'playing');

  if (fadeDir !== 0) {
    fade += fadeDir * dt * 1.6;
    if (fade <= 0) { fade = 0; fadeDir = 0; }
    document.getElementById('fade').style.opacity = String(fade);
  }
}
requestAnimationFrame(frame);

// QA / dev hook: lets the headless harness drive the real game.
window.__starfighter = {
  get sim() { return sim; },
  get state() { return state; },
  actions, input, world,
  step(dt, inp) { stepSim(sim, { ...input, ...inp }, dt); handleSimEvents(); },
};
