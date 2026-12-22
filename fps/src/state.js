// Shared mutable state. Initialized before any menu code reads it.
export const state = {
  screen: "menu", // menu | playing | paused | won | lost
  heroIndex: 0,
  missionIndex: 0,
  campaign: true,
  difficulty: "medium",
  game: null,
  settings: { music: true, sfx: true, sensitivity: 1, invertY: false },
  progress: { best: 0, wins: 0, unlocked: 0 },
  dev: { god: false },
};
