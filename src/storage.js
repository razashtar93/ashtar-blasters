// Persistence: saved progress, best score and user settings in
// localStorage. This module is imported before the menu is built, so
// `save` and `settings` are always initialized before anything reads
// them (a past bug crashed the menu by reading them too early).
import { LEVELS } from "./config.js?v=1.18.0";
import { state } from "./state.js?v=1.18.0";

// Fall back to a no-op store outside the browser (e.g. Node tests).
const store = typeof localStorage !== "undefined"
  ? localStorage
  : { getItem: () => null, setItem: () => {} };

export const save = {
  best: Number(store.getItem("ab-best") || 0),
  unlocked: Number(store.getItem("ab-unlocked") || 0), // furthest level index reached
  wins: Number(store.getItem("ab-wins") || 0),
};

export const settings = {
  sound: store.getItem("ab-sound") !== "off",
  music: store.getItem("ab-music") !== "off",
  vibrate: store.getItem("ab-vibrate") !== "off",
};
export function saveSetting(key, value) { store.setItem("ab-" + key, value ? "on" : "off"); }

// Record the result of a finished game: best score, wins, unlocks.
export function recordResult() {
  state.game.newRecord = state.game.score > save.best;
  if (state.game.newRecord) { save.best = state.game.score; store.setItem("ab-best", save.best); }
  const idx = LEVELS.indexOf(state.game.level);
  if (state.game.won) {
    save.wins++; store.setItem("ab-wins", save.wins);
    if (idx + 1 > save.unlocked) { save.unlocked = idx + 1; store.setItem("ab-unlocked", save.unlocked); }
  }
}
