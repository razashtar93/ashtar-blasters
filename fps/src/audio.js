// WebAudio SFX (synthesized, short) + streamed public-domain music.
// Audio starts only from a user gesture (Play button).
import { state } from "./state.js?v=1.0.0";

let ctx = null, musicEl = null, musicTimer = null, currentMusic = null;

export function unlockAudio() {
  if (!ctx && typeof AudioContext !== "undefined") ctx = new AudioContext();
  if (ctx?.state === "suspended") ctx.resume();
}
function tone(freq, dur, type = "sine", vol = 0.18, slide = 0) {
  if (!ctx || !state.settings.sfx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
}
export const sfx = {
  shoot: () => tone(720, 0.09, "square", 0.07, -420),
  scatter: () => tone(300, 0.16, "sawtooth", 0.12, -180),
  sniper: () => tone(1100, 0.22, "sawtooth", 0.12, -800),
  hit: () => tone(980, 0.06, "sine", 0.1),
  kill: () => { tone(660, 0.1, "triangle", 0.14); setTimeout(() => tone(990, 0.14, "triangle", 0.14), 70); },
  hurt: () => tone(160, 0.18, "sawtooth", 0.14, -60),
  reload: () => { tone(420, 0.06, "square", 0.08); setTimeout(() => tone(620, 0.06, "square", 0.08), 160); },
  pickup: () => tone(880, 0.12, "triangle", 0.14, 300),
  bark: () => { tone(240, 0.09, "square", 0.16, -90); setTimeout(() => tone(240, 0.09, "square", 0.16, -90), 140); },
  boss: () => tone(98, 0.7, "sawtooth", 0.16, 40),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.16), i * 160)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.35, "triangle", 0.14), i * 200)),
};

export function playMusic(music) {
  stopMusic();
  if (!state.settings.music || typeof Audio === "undefined") return;
  currentMusic = music;
  musicEl = new Audio(music.url);
  musicEl.volume = 0.32; musicEl.preload = "auto";
  const seek = () => { try { musicEl.currentTime = music.start; } catch {} };
  musicEl.addEventListener("loadedmetadata", seek, { once: true });
  musicEl.play().catch(() => { /* streaming blocked — silent, game continues */ });
  // Loop the chosen window instead of the whole recording.
  musicTimer = setInterval(() => {
    if (musicEl && musicEl.currentTime >= music.end) seek();
  }, 500);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  if (musicEl) { musicEl.pause(); musicEl.src = ""; musicEl = null; }
  currentMusic = null;
}
export function refreshMusicSetting() {
  if (!state.settings.music) stopMusic();
  else if (currentMusic) playMusic(currentMusic);
}
