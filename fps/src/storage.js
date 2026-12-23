// localStorage persistence. Loads before the menu builds (first visit
// with empty storage is a tested case).
import { state } from "./state.js?v=1.1.0";

const KEY = "ashtar-fps-v1";
export function loadStorage(store = globalThis.localStorage) {
  try {
    const raw = store?.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      Object.assign(state.progress, data.progress || {});
      Object.assign(state.settings, data.settings || {});
    }
  } catch { /* private mode etc. — play with defaults */ }
  return state;
}
export function saveStorage(store = globalThis.localStorage) {
  try { store?.setItem(KEY, JSON.stringify({ progress: state.progress, settings: state.settings })); } catch {}
}
export function recordResult(score, won, missionIndex) {
  state.progress.best = Math.max(state.progress.best, score);
  if (won) {
    state.progress.wins++;
    state.progress.unlocked = Math.max(state.progress.unlocked, missionIndex + 1);
  }
  saveStorage();
}
