// Shared mutable runtime state. Menu selection lives here before a run;
// the engine owns `game` while playing.
export const state = {
  screen: 'menu', // menu | playing | paused | won | lost
  missionIndex: 0,
  campaign: true,
  difficultyId: 'normal',
  game: null,
  settings: { sfx: true, music: true, sensitivity: 1 },
  progress: { unlocked: 0, best: 0, wins: 0 },
};
