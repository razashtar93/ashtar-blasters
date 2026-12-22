// WebAudio synth SFX + a small synthwave loop. No audio files, no licenses
// to track. Everything starts from a user gesture (Play button).
let ctx = null;
let master = null;
let musicTimer = null;
let musicBpm = null;
let settings = { sfx: true, music: true };

export function initAudio(nextSettings) {
  settings = nextSettings;
  if (ctx) { ctx.resume?.(); return; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, { type = 'square', vol = 0.16, slide = 0, delay = 0 } = {}) {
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

function noise(dur, vol = 0.2, delay = 0) {
  if (!ctx || !settings.sfx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 2400;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export const sfx = {
  shoot(base) { tone(base, 0.09, { type: 'sawtooth', vol: 0.1, slide: -base * 0.6 }); noise(0.05, 0.06); },
  enemyShoot() { tone(420, 0.14, { type: 'sawtooth', vol: 0.05, slide: -220 }); },
  hit() { tone(1250, 0.05, { vol: 0.08 }); },
  headshot() { tone(1800, 0.08, { vol: 0.1 }); tone(2400, 0.06, { vol: 0.07, delay: 0.04 }); },
  kill() { noise(0.28, 0.22); tone(160, 0.3, { type: 'triangle', vol: 0.18, slide: -110 }); },
  hurt() { tone(140, 0.16, { type: 'sawtooth', vol: 0.16, slide: -60 }); },
  reload() { tone(500, 0.06, { vol: 0.08 }); tone(760, 0.06, { vol: 0.08, delay: 0.14 }); },
  pickup() { tone(880, 0.1, { type: 'sine', vol: 0.14 }); tone(1320, 0.14, { type: 'sine', vol: 0.14, delay: 0.08 }); },
  emp() { tone(90, 0.55, { type: 'sawtooth', vol: 0.2, slide: 900 }); noise(0.4, 0.12); },
  objective() { [660, 880, 1100].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.14, delay: i * 0.11 })); },
  alarm() { tone(980, 0.12, { vol: 0.07 }); },
  explosion() { noise(0.7, 0.35); tone(70, 0.7, { type: 'triangle', vol: 0.28, slide: -40 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.16, delay: i * 0.16 })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.15, delay: i * 0.22 })); },
};

// Synthwave loop: minor bass line + sparse arp, tempo per mission.
const BASS = [55, 55, 65.4, 55, 49, 49, 73.4, 82.4];
const ARP = [220, 261.6, 329.6, 440, 329.6, 261.6];
export function startMusic(bpm) {
  stopMusic();
  musicBpm = bpm;
  if (!ctx || !settings.music) return;
  let step = 0;
  const stepMs = (60 / bpm / 2) * 1000;
  const tick = () => {
    if (!settings.music) return;
    const saved = settings.sfx; settings.sfx = true; // music obeys its own toggle
    tone(BASS[step % BASS.length], 0.24, { type: 'sawtooth', vol: 0.075 });
    if (step % 2 === 0) tone(ARP[(step / 2) % ARP.length | 0], 0.18, { type: 'square', vol: 0.028 });
    if (step % 4 === 2) noise(0.04, 0.025);
    settings.sfx = saved;
    step++;
  };
  tick();
  musicTimer = setInterval(tick, stepMs);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
// Pause keeps the mission tempo so resume can restart the same loop.
export function resumeMusic() {
  if (musicBpm && !musicTimer) startMusic(musicBpm);
}
