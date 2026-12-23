// Audio: synthesized sound effects (WebAudio oscillators) plus
// per-level music played from recorded loops in assets/music/.
// Music deliberately goes through an HTMLAudioElement, not
// WebAudio: iOS mutes WebAudio when the iPhone silent switch is
// on, but media-element playback still sounds (same approach as
// the FPS version). The track per level is data in config.js.
import { settings } from "./storage.js?v=2.1.0";

let audioCtx = null, musicEl = null, musicSrc = null, pausedByVisibility = false;

export function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== "running") audioCtx.resume();
    // iOS needs an actual buffer played inside the gesture to unlock output.
    const buffer = audioCtx.createBuffer(1, 1, 22050);
    const src = audioCtx.createBufferSource();
    src.buffer = buffer; src.connect(audioCtx.destination); src.start(0);
  } catch { /* no audio */ }
}

export function sfx(kind) {
  if (!settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = {
      shoot: [660, 0.06, "sine"], hit: [220, 0.08, "square"], pickup: [880, 0.12, "sine"],
      hurt: [140, 0.18, "sawtooth"], jump: [440, 0.1, "sine"], dash: [990, 0.08, "triangle"],
      warn: [196, 0.25, "square"], bark: [520, 0.16, "sawtooth"], sansa: [523, 0.14, "triangle"], win: [784, 0.35, "triangle"],
    }[kind];
    if (!notes) return;
    const [freq, dur, type] = notes;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * (kind === "jump" || kind === "pickup" ? 1.6 : 0.6)), audioCtx.currentTime + dur);
    gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
    if (kind === "win") setTimeout(() => sfx("pickup"), 160);
  } catch { /* no audio */ }
}

// One reused media element for all levels. It is created on the
// first startMusic() call, which runs inside the Play-button
// gesture (main.js -> engine.startGame), so iOS unlocks playback;
// campaign level changes then just swap `src` on the already
// unlocked element instead of creating a new one outside a gesture.
function playMusicEl() {
  try {
    const result = musicEl.play();
    // Autoplay policy / interrupted load: stay silent, game goes on.
    if (result && result.catch) result.catch(() => {});
  } catch { /* no music, game still works */ }
}

export function startMusic(level) {
  if (!settings.music || !level || !level.music || !level.music.src
      || typeof Audio === "undefined") { stopMusic(); return; }
  try {
    if (!musicEl) {
      musicEl = new Audio();
      musicEl.loop = true;
      musicEl.preload = "auto";
      musicEl.volume = 0.7;
    }
    const src = `./${level.music.src}?v=2.1.0`;
    if (musicSrc !== src) {
      musicSrc = src;
      musicEl.src = src;
    }
    // Seeking before metadata loads can throw; a fresh src starts
    // at 0 anyway, and stopMusic() already rewound a reused track.
    try { musicEl.currentTime = 0; } catch { /* not loaded yet */ }
    pausedByVisibility = false;
    playMusicEl();
  } catch { /* no music, game still works */ }
}

export function stopMusic() {
  pausedByVisibility = false;
  if (musicEl) {
    try { musicEl.pause(); musicEl.currentTime = 0; } catch { /* ignore */ }
  }
}

// A media element keeps playing in a background tab (unlike the old
// WebAudio timer, which the browser throttled), so pause it while
// the page is hidden and resume only if we were the ones who paused.
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", () => {
    if (!musicEl) return;
    if (document.hidden) {
      if (!musicEl.paused) { pausedByVisibility = true; musicEl.pause(); }
    } else if (pausedByVisibility && settings.music) {
      pausedByVisibility = false;
      playMusicEl();
    }
  });
}
