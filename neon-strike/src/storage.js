// localStorage persistence. Loaded before any menu code reads it.
const KEY = 'neon-strike-v1';

export function loadSave(storage = globalThis.localStorage) {
  const fallback = {
    progress: { unlocked: 0, best: 0, wins: 0 },
    settings: { sfx: true, music: true, sensitivity: 1 },
    difficultyId: 'normal',
  };
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    return {
      progress: { ...fallback.progress, ...data.progress },
      settings: { ...fallback.settings, ...data.settings },
      difficultyId: data.difficultyId || 'normal',
    };
  } catch {
    return fallback;
  }
}

export function saveSave(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify({
      progress: state.progress,
      settings: state.settings,
      difficultyId: state.difficultyId,
    }));
  } catch { /* private mode etc. — game continues without saving */ }
}
