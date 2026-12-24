// localStorage persistence with first-visit and corrupt-data fallbacks.
const KEY = 'starfighter-save-v1';

export function loadSave(store = globalThis.localStorage) {
  const fallback = {
    settings: { music: true, sfx: true, vibration: true, quality: 'auto' },
    progress: { best: 0, wins: 0 },
  };
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      settings: { ...fallback.settings, ...(parsed.settings || {}) },
      progress: { ...fallback.progress, ...(parsed.progress || {}) },
    };
  } catch {
    return fallback;
  }
}

export function saveSave(state, store = globalThis.localStorage) {
  try {
    store?.setItem(KEY, JSON.stringify({
      settings: state.settings,
      progress: state.progress,
    }));
  } catch { /* private mode etc. — the game still runs */ }
}
