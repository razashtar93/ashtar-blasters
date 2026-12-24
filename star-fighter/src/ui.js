// DOM UI: menu, settings, pause, end screens, HUD, markers and radar.
// Actions are injected from main.js so this module never imports the engine.
import { currentMission, objectiveTarget, labelOf } from './sim.js?v=1.1.0';
import { PLAYER } from './config.js?v=1.1.0';

const $ = (id) => document.getElementById(id);
let actions = {};
let settings = null;
let bannerUntil = 0;
const markerPool = [];

export function initUi(nextActions, nextSettings) {
  actions = nextActions;
  settings = nextSettings;
  const markers = $('markers');
  for (let i = 0; i < 16; i++) {
    const el = document.createElement('div');
    el.className = 'marker';
    el.innerHTML = '<span class="diamond"></span><span class="mtext"></span>' +
      '<div class="hpbar" hidden><div></div></div>';
    el.hidden = true;
    markers.appendChild(el);
    markerPool.push(el);
  }
  $('playBtn').addEventListener('click', () => actions.play());
  $('howBtn').addEventListener('click', () => { $('howOverlay').hidden = false; actions.ui(); });
  $('howCloseBtn').addEventListener('click', () => { $('howOverlay').hidden = true; actions.ui(); });
  $('settingsBtn').addEventListener('click', () => openSettings());
  $('pauseSettingsBtn').addEventListener('click', () => openSettings());
  $('settingsCloseBtn').addEventListener('click', () => { $('settingsOverlay').hidden = true; actions.ui(); });
  $('pauseBtn').addEventListener('click', () => actions.pause());
  $('resumeBtn').addEventListener('click', () => actions.resume());
  $('restartBtn').addEventListener('click', () => actions.restart());
  $('quitBtn').addEventListener('click', () => actions.quitToMenu());
  $('againBtn').addEventListener('click', () => actions.play());
  $('freeFlightBtn').addEventListener('click', () => actions.freeFlight());
  $('endMenuBtn').addEventListener('click', () => actions.quitToMenu());

  bindToggle('musicToggle', 'music');
  bindToggle('sfxToggle', 'sfx');
  bindToggle('vibrationToggle', 'vibration');
  $('qualitySeg').addEventListener('click', (e) => {
    const q = e.target?.dataset?.q;
    if (!q) return;
    settings.quality = q;
    syncSettings();
    actions.settingsChanged();
  });
  $('devPlanetBtn').addEventListener('click', () => actions.devJump('planet'));
  $('devBossBtn').addEventListener('click', () => actions.devJump('boss'));
  $('devVictoryBtn').addEventListener('click', () => actions.devEnd('victory'));
  $('devDefeatBtn').addEventListener('click', () => actions.devEnd('defeat'));
  $('devInvincibleBtn').addEventListener('click', (e) => {
    const on = actions.devInvincible();
    e.target.textContent = `Invincible: ${on ? 'on' : 'off'}`;
  });
  $('devRepairBtn').addEventListener('click', () => actions.devRepair());
  syncSettings();
}

function bindToggle(id, key) {
  $(id).addEventListener('click', () => {
    settings[key] = !settings[key];
    syncSettings();
    actions.settingsChanged();
    actions.ui();
  });
}

export function syncSettings() {
  for (const [id, key] of [['musicToggle', 'music'], ['sfxToggle', 'sfx'], ['vibrationToggle', 'vibration']]) {
    const el = $(id);
    el.textContent = settings[key] ? 'On' : 'Off';
    el.classList.toggle('on', !!settings[key]);
  }
  document.querySelectorAll('#qualitySeg button').forEach((b) => {
    b.classList.toggle('sel', b.dataset.q === settings.quality);
  });
}

function openSettings() {
  syncSettings();
  $('settingsOverlay').hidden = false;
  actions.ui();
}

export function showScreen(screen) {
  $('menu').hidden = screen !== 'menu';
  $('hud').hidden = !(screen === 'playing' || screen === 'paused');
  $('controls').hidden = screen !== 'playing';
  $('markers').hidden = screen !== 'playing';
  $('pauseOverlay').hidden = screen !== 'paused';
  $('endOverlay').hidden = !(screen === 'victory' || screen === 'defeat');
  if (screen === 'menu' || screen === 'victory' || screen === 'defeat') {
    $('settingsOverlay').hidden = true;
    $('howOverlay').hidden = true;
  }
  document.body.classList.toggle('playing', screen === 'playing');
}

export function setBestLine(progress) {
  $('bestLine').textContent = progress.best > 0
    ? `🏆 Best score ${progress.best.toLocaleString()} · Victories ${progress.wins}`
    : '';
}

export function showBanner(title, detail, seconds = 4.2) {
  $('bannerTitle').textContent = title;
  $('bannerDetail').textContent = detail;
  $('banner').hidden = false;
  bannerUntil = performance.now() + seconds * 1000;
}

export function showEnd(sim, progress) {
  const victory = sim.over === 'victory';
  $('endEmoji').textContent = victory ? '🏆' : '💥';
  $('endTitle').textContent = victory ? 'Victory, Guardian!' : 'Ship destroyed';
  $('endText').textContent = victory
    ? 'The Dreadnought is down and the planet breathes again. The belt, the forests and the oceans are safe — thanks to you.'
    : 'Your fighter broke apart among the stars. The planet still needs its Guardian — launch again.';
  $('endScore').textContent = sim.score.toLocaleString();
  const mins = Math.floor(sim.time / 60), secs = Math.floor(sim.time % 60);
  $('endStats').innerHTML =
    `Kills ${sim.kills} · Time ${mins}:${String(secs).padStart(2, '0')}<br />` +
    `Best score ${progress.best.toLocaleString()} · Victories ${progress.wins}`;
  $('freeFlightBtn').hidden = !victory;
}

function clampToEdge(nx, ny) {
  // Keep off-screen objective markers pinned to the screen edge.
  const m = 0.76;
  const scale = Math.max(Math.abs(nx) / m, Math.abs(ny) / m, 1);
  return { x: (nx / scale * 0.5 + 0.5) * window.innerWidth,
           y: (-ny / scale * 0.5 + 0.5) * window.innerHeight };
}

export function updateHud(sim, world) {
  const p = sim.player;
  $('hullFill').style.width = `${Math.max(0, p.hull / PLAYER.hull * 100)}%`;
  $('shieldFill').style.width = `${Math.max(0, p.shield / PLAYER.shield * 100)}%`;
  $('hullNum').textContent = Math.ceil(p.hull);
  $('shieldNum').textContent = Math.ceil(p.shield);
  $('scoreLine').textContent = `Score ${sim.score.toLocaleString()}`;
  const alt = sim.zone === 'planet' ? Math.max(0, Math.round(p.y)) : Math.round(p.y);
  $('speedLine').textContent =
    `Speed ${Math.round(p.speed * 3.6)} km/h · ${sim.zone === 'planet' ? 'Alt' : 'Y'} ${alt} m`;
  const mission = currentMission(sim);
  $('objectiveTitle').textContent = sim.freeFlight ? 'Free flight' : `Mission ${sim.phaseIndex + 1}/5 · ${mission.title}`;
  const alive = sim.enemies.filter((e) => e.alive).length;
  $('objectiveDetail').textContent = sim.freeFlight
    ? 'No objectives. Enjoy the view.'
    : mission.detail + (alive && (mission.id === 'drones' || mission.id === 'planet')
      ? ` (${alive} remaining)` : '');
  $('zoneLine').textContent = sim.zone === 'space' ? '◆ Space sector ◆' : '◆ Planet surface ◆';
  $('lockRing').classList.toggle('locked', sim.lockId !== null);
  $('missileBtn').classList.toggle('cooling', p.missileCd > 0 || sim.lockId === null);
  $('damageVignette').style.opacity = String(Math.min(1, p.hurtFlash));
  if (!$('banner').hidden && performance.now() > bannerUntil) $('banner').hidden = true;

  updateMarkers(sim, world);
  drawRadar(sim);
}

function updateMarkers(sim, world) {
  const p = sim.player;
  const target = objectiveTarget(sim);
  let idx = 0;
  const place = (x, y, z, cls, text, hpFrac) => {
    if (idx >= markerPool.length) return;
    const el = markerPool[idx++];
    const proj = world.project(x, y, z);
    const dist = Math.round(Math.hypot(x - p.x, y - p.y, z - p.z));
    let sx = proj.x, sy = proj.y;
    if (proj.offscreen) {
      if (cls !== 'marker objective') { el.hidden = true; return; }
      const edge = clampToEdge(proj.behind ? -proj.nx : proj.nx, proj.behind ? -0.9 : proj.ny);
      sx = edge.x; sy = edge.y;
    }
    el.hidden = false;
    el.className = cls;
    el.style.left = `${sx}px`;
    el.style.top = `${sy - 34}px`;
    el.querySelector('.mtext').textContent = `${text} ${dist}m`;
    const hp = el.querySelector('.hpbar');
    if (hpFrac !== null && hpFrac < 1) {
      hp.hidden = false;
      hp.firstElementChild.style.width = `${Math.max(0, hpFrac * 100)}%`;
    } else hp.hidden = true;
  };
  if (target) place(target.x, target.y, target.z, 'marker objective', `◆ ${target.label}`, null);
  for (const e of sim.enemies) {
    if (!e.alive) continue;
    if (target && target.enemyId === e.id) {
      // Objective marker already covers it; still show its HP via enemy marker skip.
      continue;
    }
    place(e.x, e.y, e.z, 'marker enemy', labelOf(e.kind), e.hp / e.maxHp);
  }
  for (; idx < markerPool.length; idx++) markerPool[idx].hidden = true;
}

function drawRadar(sim) {
  const canvas = $('radar');
  const g = canvas.getContext('2d');
  const S = canvas.width, C = S / 2, R = C - 8;
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(74,222,128,.5)';
  g.lineWidth = 2;
  for (const frac of [0.38, 0.7, 1]) {
    g.beginPath(); g.arc(C, C, R * frac, 0, Math.PI * 2); g.stroke();
  }
  g.beginPath(); g.moveTo(C - R, C); g.lineTo(C + R, C);
  g.moveTo(C, C - R); g.lineTo(C, C + R); g.stroke();
  // Sweep.
  const sweep = (sim.time * 0.9) % (Math.PI * 2);
  const grad = g.createConicGradient?.(sweep, C, C);
  if (grad) {
    grad.addColorStop(0, 'rgba(74,222,128,.35)');
    grad.addColorStop(0.18, 'rgba(74,222,128,0)');
    grad.addColorStop(1, 'rgba(74,222,128,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.fill();
  }
  const p = sim.player;
  const range = 900;
  const plot = (x, z, color, size) => {
    // Rotate into ship-relative space: up = nose.
    const dx = x - p.x, dz = z - p.z;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    let px = rx / range * R, py = rz / range * R;
    const len = Math.hypot(px, py);
    if (len > R - 5) { px *= (R - 5) / len; py *= (R - 5) / len; }
    g.fillStyle = color;
    g.beginPath(); g.arc(C + px, C + py, size, 0, Math.PI * 2); g.fill();
  };
  const target = objectiveTarget(sim);
  for (const e of sim.enemies) if (e.alive) plot(e.x, e.z, '#f87171', e.kind === 'boss' ? 8 : 5);
  if (target) plot(target.x, target.z, '#facc15', 7);
  // Player arrow.
  g.fillStyle = '#7df9ff';
  g.beginPath();
  g.moveTo(C, C - 11); g.lineTo(C - 7, C + 8); g.lineTo(C + 7, C + 8);
  g.closePath(); g.fill();
}
