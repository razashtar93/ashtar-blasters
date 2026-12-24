// Shared app state: screen flow and settings. Simulation state lives in sim.js.
export const state = {
  screen: 'menu', // menu | playing | paused | victory | defeat
  settings: { music: true, sfx: true, vibration: true, quality: 'auto' },
  progress: { best: 0, wins: 0 },
  devUnlocked: false,
};
