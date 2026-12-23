// Composition root: wires the modules together and runs the frame
// loop. All behavior lives in the modules; this file only connects
// them, so the dependency graph stays one-directional:
//
//   config  <- state, storage
//   storage <- audio, ui, render, engine
//   input, ui, audio <- engine
//   everything <- main
import { state } from "./state.js?v=2.1.0";
import { sfx, startMusic, stopMusic, unlockAudio } from "./audio.js?v=2.1.0";
import { initInput } from "./input.js?v=2.1.0";
import { buildMenu, initSettings, initFullscreenButton, initBallRainButton } from "./ui.js?v=2.1.0";
import { startGame, update, spawnConfetti, defeatBossIfDead } from "./engine.js?v=2.1.0";
import { initRenderer, draw } from "./render.js?v=2.1.0";

const canvas = document.getElementById("game");
const menu = document.getElementById("menu");
initRenderer(canvas.getContext("2d"));

// Saved progress/settings are loaded by storage.js at import time,
// before the menu first reads them.
buildMenu();

document.getElementById("play").onclick = () => {
  menu.style.display = "none";
  document.getElementById("controls").style.display = "flex";
  document.getElementById("sansaBtn").style.display = "block";
  startGame();
};
initFullscreenButton();
initSettings({ sfx, startMusic, stopMusic, unlockAudio, spawnConfetti });
initBallRainButton({ sfx, defeatBossIfDead });
initInput({
  canvas,
  // Tap on the end screen returns to the lobby.
  onCanvasTap: () => {
    if (state.game && (state.game.over || state.game.won)) {
      stopMusic(); // already stopped at win/lose; belt and braces
      // Clear the inline display so the stylesheet layout applies
      // (flex-centred on large screens, block/scrollable on phones).
      state.game = null; menu.style.display = "";
      document.getElementById("sansaBtn").style.display = "none";
      buildMenu();
    }
  },
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
