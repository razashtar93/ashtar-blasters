// DOM UI: menus, HUD, banners, settings. Game actions are injected by main.
import { MISSIONS, DIFFICULTIES, VERSION } from './config.js?v=1.0.0';
import { state } from './state.js?v=1.0.0';

const $ = (id) => document.getElementById(id);
let actions = null;
let bannerTimer = null;

export function initUi(injected) {
  actions = injected;
  $('version').textContent = `גרסה ${VERSION}`;
  buildMenu();
  $('playBtn').addEventListener('click', () => actions.play());
  $('settingsBtn').addEventListener('click', () => show('settings'));
  $('settingsClose').addEventListener('click', () => show(state.screen === 'paused' ? 'pause' : 'menu'));
  $('resumeBtn').addEventListener('click', () => actions.resume());
  $('restartBtn').addEventListener('click', () => actions.play());
  $('quitBtn').addEventListener('click', () => actions.quitToMenu());
  $('againBtn').addEventListener('click', () => actions.play());
  $('nextBtn').addEventListener('click', () => actions.nextMission());
  $('menuBtn').addEventListener('click', () => actions.quitToMenu());
  $('fullscreenBtn').addEventListener('click', () => actions.fullscreen());
  for (const [id, key] of [['sfxChk', 'sfx'], ['musicChk', 'music']]) {
    $(id).checked = state.settings[key];
    $(id).addEventListener('change', (e) => {
      state.settings[key] = e.target.checked;
      actions.settingsChanged();
    });
  }
  const sens = $('sensRange');
  sens.value = state.settings.sensitivity;
  sens.addEventListener('input', (e) => {
    state.settings.sensitivity = Number(e.target.value);
    actions.settingsChanged();
  });
  $('devSkip').addEventListener('click', () => actions.dev('skip'));
  $('devBoss').addEventListener('click', () => actions.dev('boss'));
  $('devWin').addEventListener('click', () => actions.dev('win'));
  $('devGod').addEventListener('click', () => actions.dev('god'));
}

export function buildMenu() {
  const missions = $('missionGrid');
  missions.innerHTML = '';
  const campaignCard = document.createElement('button');
  campaignCard.className = 'card' + (state.campaign ? ' sel' : '');
  campaignCard.innerHTML = '▶ מבצע מלא<small>שלוש המשימות ברצף</small>';
  campaignCard.addEventListener('click', () => {
    state.campaign = true; state.missionIndex = 0; buildMenu();
  });
  missions.append(campaignCard);
  MISSIONS.forEach((m, i) => {
    const locked = i > state.progress.unlocked;
    const card = document.createElement('button');
    card.className = 'card' + (!state.campaign && state.missionIndex === i ? ' sel' : '');
    card.disabled = locked;
    card.innerHTML = `${locked ? '🔒 ' : ''}${m.name}<small>${m.brief}</small>`;
    card.addEventListener('click', () => {
      state.campaign = false; state.missionIndex = i; buildMenu();
    });
    missions.append(card);
  });
  const diffs = $('diffRow');
  diffs.innerHTML = '';
  for (const d of DIFFICULTIES) {
    const b = document.createElement('button');
    b.className = 'pill' + (state.difficultyId === d.id ? ' sel' : '');
    b.textContent = d.name;
    b.addEventListener('click', () => { state.difficultyId = d.id; buildMenu(); actions.settingsChanged(); });
    diffs.append(b);
  }
  $('bestLine').textContent = state.progress.best
    ? `🏆 שיא: ${state.progress.best} · ניצחונות: ${state.progress.wins}` : '';
}

export function show(screen) {
  state.screen = screen;
  $('menu').hidden = screen !== 'menu';
  $('settings').hidden = screen !== 'settings';
  $('pause').hidden = screen !== 'paused';
  $('end').hidden = screen !== 'won' && screen !== 'lost';
  const inGame = screen === 'playing';
  $('hud').hidden = !inGame;
  $('touchUI').hidden = !inGame;
  if (screen === 'menu') buildMenu();
}

export function banner(title, sub) {
  if (!title && !sub) return;
  const el = $('banner');
  $('bannerTitle').textContent = title || '';
  $('bannerSub').textContent = sub || '';
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), title ? 2600 : 1500);
}

export function hitmarker(kill, headshot) {
  const el = $('hitmark');
  el.textContent = kill ? '☠' : headshot ? '✦' : '✕';
  el.style.color = kill ? '#facc15' : headshot ? '#e879f9' : '#fff';
  el.classList.remove('pop');
  void el.offsetWidth; // restart animation
  el.classList.add('pop');
}

export function updateHud(h) {
  if (!h) return;
  $('hpFill').style.width = `${Math.max(0, (h.hp / h.maxHp) * 100)}%`;
  $('hpFill').style.background = h.hp > 50 ? '#22c55e' : h.hp > 25 ? '#f59e0b' : '#ef4444';
  $('hpNum').textContent = h.hp;
  $('scoreNum').textContent = h.score;
  $('enemiesNum').textContent = h.enemiesLeft;
  $('objectiveText').textContent = '🎯 ' + h.objective;
  $('ammoNum').textContent = h.reloading ? 'טוען…' : `${h.ammo} / ${h.mag}`;
  $('weaponName').textContent = `${h.weaponIcon} ${h.weaponName}` +
    (h.overcharge ? ' ⚡' : '');
  $('channelWrap').hidden = h.channel === null;
  if (h.channel !== null) $('channelFill').style.width = `${h.channel * 100}%`;
  $('bossWrap').hidden = !h.boss;
  if (h.boss) {
    $('bossName').textContent = '👹 ' + h.boss.name;
    $('bossFill').style.width = `${h.boss.frac * 100}%`;
  }
  $('vignette').style.opacity = h.hurtAgo < 0.45 ? String(0.85 - h.hurtAgo) : '0';
  const empBtn = $('empBtn');
  empBtn.classList.toggle('ready', h.empReady);
  $('empFill').style.width = `${h.empFrac * 100}%`;
  const marker = $('marker');
  if (h.marker && !h.marker.behind) {
    marker.hidden = false;
    marker.style.left = `${h.marker.x}%`;
    marker.style.top = `${h.marker.y}%`;
    $('markerDist').textContent = `${h.marker.dist}מ׳`;
  } else marker.hidden = true;
}

export function showEnd(win, stats, hasNext) {
  $('endTitle').textContent = win ? '🏆 המשימה הושלמה!' : '💥 הסוכן נפל';
  $('endStars').textContent = win ? '⭐'.repeat(stats.stars) : '';
  $('endStats').innerHTML =
    `ניקוד: <b>${stats.score}</b><br>השמדות: <b>${stats.kills}</b>` +
    `<br>דיוק: <b>${stats.accuracy}%</b>` +
    (stats.newBest ? '<br>🏆 שיא חדש!' : '');
  $('nextBtn').hidden = !hasNext;
  show(win ? 'won' : 'lost');
}
