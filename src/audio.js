// Audio: synthesized sound effects and per-level music loops.
// Everything is generated with WebAudio oscillators — no audio files.
// Music patterns are data (MUSIC below); the final boss gets its own
// original epic violin-metal arrangement in startEpicMusic().
import { settings } from "./storage.js?v=1.18.1";

let audioCtx = null, musicTimer = null;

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

// Rich per-level music: lead melody + bass line + kick/hat drums, all
// synthesized. Each level has its own tempo, wave and pattern.
const MUSIC = {
  ohad: { tempo: 215, wave: "sawtooth",
    lead: [330, 0, 392, 494, 587, 0, 494, 392, 330, 0, 392, 494, 440, 392, 330, 0],
    bass: [82, 82, 98, 82, 110, 110, 98, 82] },
  eitan: { tempo: 165, wave: "square",
    lead: [392, 494, 587, 494, 659, 587, 494, 392, 440, 494, 587, 784, 659, 587, 494, 0],
    bass: [98, 98, 98, 123, 98, 98, 147, 123] },
};
function tone(freq, dur, type, vol, slideTo) {
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
export function startMusic(level) {
  stopMusic();
  if (!settings.music) return;
  unlockAudio();
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (level.id === "raz") { startEpicMusic(); return; }
    const song = MUSIC[level.id] || MUSIC.ohad;
    let step = 0;
    const tick = () => {
      const leadNote = song.lead[step % song.lead.length];
      if (leadNote) tone(leadNote, 0.19, song.wave, 0.045);
      if (step % 2 === 0) tone(song.bass[(step / 2) % song.bass.length | 0], 0.2, "triangle", 0.11);
      if (step % 4 === 0) tone(150, 0.13, "sine", 0.13, 45); // kick
      if (step % 4 === 2) tone(6000, 0.04, "square", 0.012); // hat
      step++;
    };
    tick();
    musicTimer = setInterval(tick, song.tempo);
  } catch { /* no audio, game still works */ }
}
// Original epic violin-metal for the final boss: fast minor arpeggio lead
// with vibrato over palm-muted chugs and a driving kick/hat pattern.
function startEpicMusic() {
  const lead = [440, 523, 659, 880, 784, 659, 523, 659, 440, 523, 659, 1047, 880, 784, 659, 587];
  const chug = [110, 110, 110, 131, 110, 110, 98, 98];
  let step = 0;
  const tick = () => {
    const t = audioCtx.currentTime;
    // violin-ish lead: sawtooth + vibrato, lowpassed
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter();
    osc.type = "sawtooth";
    osc.frequency.value = lead[step % lead.length];
    const vib = audioCtx.createOscillator(), vibGain = audioCtx.createGain();
    vib.frequency.value = 6; vibGain.gain.value = 6;
    vib.connect(vibGain).connect(osc.frequency);
    filter.type = "lowpass"; filter.frequency.value = 2600;
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(filter).connect(gain).connect(audioCtx.destination);
    osc.start(t); vib.start(t); osc.stop(t + 0.17); vib.stop(t + 0.17);
    // palm-muted guitar chug every other step
    if (step % 2 === 0) {
      const g = audioCtx.createOscillator(), gg = audioCtx.createGain();
      g.type = "square"; g.frequency.value = chug[(step / 2) % chug.length | 0];
      gg.gain.setValueAtTime(0.05, t);
      gg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      g.connect(gg).connect(audioCtx.destination);
      g.start(t); g.stop(t + 0.1);
    }
    // kick on quarters, hat offbeat (noise burst)
    if (step % 4 === 0) {
      const k = audioCtx.createOscillator(), kg = audioCtx.createGain();
      k.frequency.setValueAtTime(150, t);
      k.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      kg.gain.setValueAtTime(0.12, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      k.connect(kg).connect(audioCtx.destination);
      k.start(t); k.stop(t + 0.14);
    }
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 150);
}
export function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }
