// Audio: synthesized SFX (WebAudio) + a recorded classical music loop played
// as a media file. On iPhone the silent switch mutes WebAudio SFX but a
// recorded track still plays — same behavior Raz already knows from the
// other games. Everything starts from a user gesture (Play).
let ctx = null;
let master = null;
let settings = { sfx: true, music: true };
let musicEl = null;
let musicWanted = false;

export function initAudio(nextSettings) {
  settings = nextSettings;
  if (!musicEl && typeof Audio !== 'undefined') {
    // Shared with the sibling games in this repo (identical file, already
    // published at the repo root) so it is not duplicated per game.
    musicEl = new Audio('../assets/music/beethoven5-loop.ogg');
    musicEl.loop = true;
    musicEl.volume = 0.42;
    musicEl.preload = 'auto';
  }
  if (ctx) { ctx.resume?.(); return; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, { type = 'square', vol = 0.14, slide = 0, delay = 0 } = {}) {
  if (!ctx || !settings.sfx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.2, delay = 0, cutoff = 2400) {
  if (!ctx || !settings.sfx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cutoff;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export const sfx = {
  laser() { tone(1480, 0.12, { type: 'sawtooth', vol: 0.055, slide: -980 }); },
  enemyFire() { tone(520, 0.13, { type: 'sawtooth', vol: 0.03, slide: -260 }); },
  hit() { tone(1250, 0.05, { vol: 0.06 }); },
  lock() { tone(1560, 0.07, { type: 'sine', vol: 0.09 }); tone(1560, 0.07, { type: 'sine', vol: 0.09, delay: 0.1 }); },
  noLock() { tone(300, 0.12, { type: 'square', vol: 0.06 }); },
  missile() { noise(0.5, 0.16, 0, 1200); tone(220, 0.45, { type: 'sawtooth', vol: 0.07, slide: 520 }); },
  explosion(big) {
    noise(big ? 1.1 : 0.55, big ? 0.4 : 0.24, 0, 900);
    tone(big ? 55 : 80, big ? 1.0 : 0.5, { type: 'triangle', vol: 0.3, slide: -35 });
  },
  playerHit() { tone(150, 0.16, { type: 'sawtooth', vol: 0.14, slide: -70 }); noise(0.12, 0.1); },
  crash() { noise(0.35, 0.3, 0, 700); tone(90, 0.35, { type: 'triangle', vol: 0.25, slide: -40 }); },
  objective() { [660, 880, 1174].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.13, delay: i * 0.11 })); },
  gate() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.3, { type: 'sine', vol: 0.12, delay: i * 0.09 })); },
  ui() { tone(840, 0.06, { type: 'sine', vol: 0.07 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.15, delay: i * 0.15 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.14, delay: i * 0.2 })); },
};

export function startMusic() {
  musicWanted = true;
  if (!settings.music || !musicEl) return;
  musicEl.play().catch(() => { /* gesture policy; Play button retries */ });
}
export function stopMusic() {
  musicWanted = false;
  musicEl?.pause();
}
export function pauseMusic() { musicEl?.pause(); }
export function resumeMusic() {
  if (musicWanted && settings.music) musicEl?.play().catch(() => {});
}
export function applyMusicSetting() {
  if (!settings.music) musicEl?.pause();
  else if (musicWanted) musicEl?.play().catch(() => {});
}
export function isMusicPlaying() {
  return !!musicEl && !musicEl.paused;
}
