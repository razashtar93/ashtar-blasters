// Shared mutable game state and canvas constants.
//
// The game is a single-page canvas app, so menu selection, the running
// game object and dev-mode flags live in one plain object that every
// module reads and writes. Keeping it explicit (instead of globals
// scattered across files) makes the data flow easy to follow:
// ui.js writes the selection, engine.js owns state.game while playing,
// render.js only reads.
import { HEROES, LEVELS } from "./config.js?v=1.18.1";

export const W = 960, H = 540, GROUND = 470;

export const state = {
  // Menu selection (defaults: first hero, full campaign).
  selHero: HEROES[0],
  selLevel: LEVELS[0],
  selDiff: "medium",
  selMode: "regular",
  selCampaign: true,
  // The running game, or null while in the menu. Created by
  // engine.startGame(); see there for the full shape.
  game: null,
  // Dev-mode flags (settings panel). devSansaPending exists because
  // settings are only reachable from the menu, before a game exists.
  devGod: false,
  devSansaPending: false,
};
