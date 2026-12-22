// Input adapter: keyboard + pointer-lock mouse on desktop, virtual stick +
// drag-look + buttons on touch. Exposes a plain `input` object the engine
// polls each frame; discrete actions go through callbacks injected by main.
export const input = {
  moveX: 0, moveZ: 0, sprint: false, firing: false, ads: false,
  lookDX: 0, lookDY: 0, touchMode: false,
};

const keys = new Set();
let stickVec = { x: 0, y: 0 };

function recomputeMove() {
  let x = stickVec.x, z = stickVec.y;
  if (keys.has('KeyA')) x -= 1;
  if (keys.has('KeyD')) x += 1;
  if (keys.has('KeyW')) z -= 1;
  if (keys.has('KeyS')) z += 1;
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  input.moveX = x; input.moveZ = z;
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') ||
    Math.hypot(stickVec.x, stickVec.y) > 0.92;
}

export function initInput(els, actions) {
  const { canvas, stick, knob, look, buttons } = els;

  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code); recomputeMove();
    if (e.code === 'Space') { actions.jump(); e.preventDefault(); }
    if (e.code === 'KeyR') actions.reload();
    if (e.code === 'KeyQ') actions.emp();
    if (e.code === 'Digit1') actions.weapon(0);
    if (e.code === 'Digit2') actions.weapon(1);
    if (e.code === 'Digit3') actions.weapon(2);
    if (e.code === 'Escape' || e.code === 'KeyP') actions.pause();
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); recomputeMove(); });
  addEventListener('blur', () => resetInput());

  canvas.addEventListener('mousedown', (e) => {
    if (input.touchMode) return;
    if (document.pointerLockElement !== canvas) { actions.requestLock(); return; }
    if (e.button === 0) input.firing = true;
    if (e.button === 2) input.ads = true;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) input.firing = false;
    if (e.button === 2) input.ads = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    input.lookDX += e.movementX;
    input.lookDY += e.movementY;
  });

  // --- Touch ---
  const markTouch = () => { input.touchMode = true; actions.onTouchMode(); };
  addEventListener('touchstart', markTouch, { once: true, passive: true });

  let stickId = null;
  const stickMove = (t) => {
    const r = stick.getBoundingClientRect();
    let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    stickVec = { x: dx, y: dy };
    knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
    recomputeMove();
  };
  stick.addEventListener('touchstart', (e) => {
    e.preventDefault(); markTouch();
    stickId = e.changedTouches[0].identifier; stickMove(e.changedTouches[0]);
  }, { passive: false });
  stick.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === stickId) stickMove(t);
  }, { passive: false });
  const stickEnd = (e) => {
    for (const t of e.changedTouches) if (t.identifier === stickId) {
      stickId = null; stickVec = { x: 0, y: 0 };
      knob.style.transform = 'translate(-50%,-50%)'; recomputeMove();
    }
  };
  stick.addEventListener('touchend', stickEnd);
  stick.addEventListener('touchcancel', stickEnd);

  let lookId = null, lastX = 0, lastY = 0;
  look.addEventListener('touchstart', (e) => {
    markTouch();
    const t = e.changedTouches[0];
    lookId = t.identifier; lastX = t.clientX; lastY = t.clientY;
  }, { passive: true });
  look.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === lookId) {
      input.lookDX += (t.clientX - lastX) * 2.6;
      input.lookDY += (t.clientY - lastY) * 2.6;
      lastX = t.clientX; lastY = t.clientY;
    }
  }, { passive: false });
  const lookEnd = (e) => {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
  };
  look.addEventListener('touchend', lookEnd);
  look.addEventListener('touchcancel', lookEnd);

  const bindHold = (el, on, off) => {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); markTouch(); on(); }, { passive: false });
    el.addEventListener('touchend', (e) => { e.preventDefault(); off?.(); }, { passive: false });
    el.addEventListener('touchcancel', () => off?.());
    el.addEventListener('mousedown', (e) => { e.preventDefault(); on(); });
    el.addEventListener('mouseup', () => off?.());
  };
  bindHold(buttons.fire, () => { input.firing = true; }, () => { input.firing = false; });
  bindHold(buttons.jump, () => actions.jump());
  bindHold(buttons.reload, () => actions.reload());
  bindHold(buttons.weapon, () => actions.cycleWeapon());
  bindHold(buttons.emp, () => actions.emp());
  bindHold(buttons.pause, () => actions.pause());

  // iOS anti-zoom guards scoped to the game surface.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  let lastTap = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTap < 300 && e.target === canvas) e.preventDefault();
    lastTap = now;
  }, { passive: false });
}

export function resetInput() {
  keys.clear(); stickVec = { x: 0, y: 0 };
  input.moveX = input.moveZ = input.lookDX = input.lookDY = 0;
  input.firing = input.ads = input.sprint = false;
}
