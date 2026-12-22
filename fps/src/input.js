// One input snapshot for desktop (WASD + pointer lock) and phone
// (left stick move, drag right side look, FIRE button). Engine reads
// only this object; it never touches DOM events.
import { state } from "./state.js?v=1.0.0";

export const input = {
  moveX: 0, moveZ: 0, lookDX: 0, lookDY: 0,
  firing: false, jump: false, sprint: false,
  reloadPressed: false, weaponPressed: -1, pausePressed: false, sansaPressed: false,
  locked: false, touchMode: false,
};
const keys = new Set();

export function initInput(canvas, els) {
  addEventListener("keydown", e => {
    keys.add(e.code);
    if (e.code === "KeyR") input.reloadPressed = true;
    if (e.code === "Digit1") input.weaponPressed = 0;
    if (e.code === "Digit2") input.weaponPressed = 1;
    if (e.code === "Digit3") input.weaponPressed = 2;
    if (e.code === "KeyQ") input.sansaPressed = true;
    if (e.code === "Escape" || e.code === "KeyP") input.pausePressed = true;
    if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", e => keys.delete(e.code));
  document.addEventListener("pointerlockchange", () => {
    input.locked = document.pointerLockElement === canvas;
    if (!input.locked && state.screen === "playing" && !input.touchMode) input.pausePressed = true;
  });
  addEventListener("mousemove", e => {
    if (!input.locked) return;
    input.lookDX += e.movementX; input.lookDY += e.movementY;
  });
  addEventListener("mousedown", e => { if (e.button === 0 && state.screen === "playing" && (input.locked || e.target === canvas)) input.firing = true; });
  addEventListener("mouseup", e => { if (e.button === 0 && !els.fire.dataset.held) input.firing = false; });
  // iOS anti-zoom guards on the game surface only.
  for (const ev of ["gesturestart", "dblclick", "contextmenu"])
    canvas.addEventListener(ev, e => e.preventDefault());

  // --- Touch: left stick, right-side look drag, buttons ---
  const stick = els.stick, knob = els.knob;
  let stickId = null, lookId = null, lastLook = null;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  stick.addEventListener("touchstart", e => {
    input.touchMode = true; stickId = e.changedTouches[0].identifier; e.preventDefault();
  }, { passive: false });
  els.look.addEventListener("touchstart", e => {
    input.touchMode = true;
    const t = e.changedTouches[0]; lookId = t.identifier; lastLook = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  addEventListener("touchmove", e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        const r = stick.getBoundingClientRect();
        let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
        const m = Math.hypot(dx, dy), max = r.width / 2;
        if (m > max) { dx *= max / m; dy *= max / m; }
        setKnob(dx, dy);
        input.moveX = dx / max; input.moveZ = dy / max;
        input.sprint = m > max * 0.92;
      } else if (t.identifier === lookId && lastLook) {
        input.lookDX += (t.clientX - lastLook.x) * 2.4;
        input.lookDY += (t.clientY - lastLook.y) * 2.4;
        lastLook = { x: t.clientX, y: t.clientY };
      }
    }
    if (state.screen === "playing") e.preventDefault();
  }, { passive: false });
  const endTouch = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; input.moveX = input.moveZ = 0; input.sprint = false; setKnob(0, 0); }
      if (t.identifier === lookId) { lookId = null; lastLook = null; }
    }
  };
  addEventListener("touchend", endTouch); addEventListener("touchcancel", endTouch);

  const hold = (el, on, off) => {
    el.addEventListener("touchstart", e => { input.touchMode = true; e.preventDefault(); on(); }, { passive: false });
    el.addEventListener("touchend", e => { e.preventDefault(); off?.(); }, { passive: false });
    el.addEventListener("mousedown", e => { e.preventDefault(); on(); });
    el.addEventListener("mouseup", () => off?.());
  };
  hold(els.fire, () => { els.fire.dataset.held = "1"; input.firing = true; },
       () => { delete els.fire.dataset.held; input.firing = false; });
  hold(els.jump, () => { input.jump = true; }, () => { input.jump = false; });
  hold(els.reload, () => { input.reloadPressed = true; });
  hold(els.weapon, () => { input.weaponPressed = -2; }); // cycle
  hold(els.sansa, () => { input.sansaPressed = true; });
  hold(els.pause, () => { input.pausePressed = true; });
}

export function pollKeyboard() {
  if (input.touchMode && (input.moveX || input.moveZ)) return;
  input.moveX = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  input.moveZ = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
  input.jump = keys.has("Space");
  input.sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
}
export function lockPointer(canvas) {
  if (!input.touchMode && canvas.requestPointerLock) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
}
export function unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
export function consumeFrame() {
  input.lookDX = input.lookDY = 0;
  input.reloadPressed = input.pausePressed = input.sansaPressed = false;
  input.weaponPressed = -1;
}
