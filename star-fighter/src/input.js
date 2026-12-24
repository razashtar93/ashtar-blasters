// Touch + keyboard input. Virtual joystick (dynamic origin in its zone),
// hold buttons for fire/boost, tap for missile. Held input is cleared on
// touchcancel / blur / visibility loss so nothing can stick on.
export const input = {
  steerX: 0, steerY: 0, fire: false, boost: false, brake: false, missile: false,
};

const keys = new Set();
let joyPointer = null;
let joyOrigin = { x: 0, y: 0 };

export function clearInput() {
  input.steerX = 0; input.steerY = 0;
  input.fire = false; input.boost = false; input.brake = false; input.missile = false;
  keys.clear();
  joyPointer = null;
  document.querySelectorAll('.touch-btn.held').forEach((el) => el.classList.remove('held'));
  const knob = document.getElementById('joyKnob');
  if (knob) knob.style.transform = 'translate(-50%,-50%)';
}

function bindHold(el, prop) {
  if (!el) return;
  const on = (e) => { e.preventDefault(); input[prop] = true; el.classList.add('held'); };
  const off = () => { input[prop] = false; el.classList.remove('held'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('touchcancel', () => off?.());
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function initInput({ onPause, onAnyGesture } = {}) {
  const zone = document.getElementById('joyZone');
  const base = document.getElementById('joyBase');
  const knob = document.getElementById('joyKnob');

  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    onAnyGesture?.();
    joyPointer = e.pointerId;
    const rect = zone.getBoundingClientRect();
    // Clamp the dynamic origin inside the zone so the stick never leaves it.
    joyOrigin = {
      x: Math.max(rect.left + 62, Math.min(rect.right - 62, e.clientX)),
      y: Math.max(rect.top + 62, Math.min(rect.bottom - 62, e.clientY)),
    };
    base.style.left = `${joyOrigin.x - rect.left}px`;
    base.style.top = `${joyOrigin.y - rect.top}px`;
    zone.setPointerCapture?.(e.pointerId);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointer) return;
    const dx = e.clientX - joyOrigin.x;
    const dy = e.clientY - joyOrigin.y;
    const max = 52;
    const len = Math.hypot(dx, dy);
    const scale = len > max ? max / len : 1;
    input.steerX = (dx * scale) / max;
    input.steerY = -(dy * scale) / max; // push up = climb
    knob.style.transform =
      `translate(calc(-50% + ${dx * scale}px), calc(-50% + ${dy * scale}px))`;
  });
  const joyEnd = (e) => {
    if (e.pointerId !== joyPointer) return;
    joyPointer = null;
    input.steerX = 0; input.steerY = 0;
    knob.style.transform = 'translate(-50%,-50%)';
    base.style.left = ''; base.style.top = '';
  };
  zone.addEventListener('pointerup', joyEnd);
  zone.addEventListener('pointercancel', joyEnd);
  zone.addEventListener('touchcancel', () => { joyPointer = null; input.steerX = 0; input.steerY = 0; });

  bindHold(document.getElementById('fireBtn'), 'fire');
  bindHold(document.getElementById('boostBtn'), 'boost');
  const missileBtn = document.getElementById('missileBtn');
  missileBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.missile = true; // edge-triggered; main clears after each step
    missileBtn.classList.add('held');
  });
  const missileOff = () => missileBtn.classList.remove('held');
  missileBtn.addEventListener('pointerup', missileOff);
  missileBtn.addEventListener('pointercancel', missileOff);
  missileBtn.addEventListener('touchcancel', () => missileOff?.());

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') { input.fire = true; e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.boost = true;
    if (e.code === 'KeyF') input.missile = true;
    if (e.code === 'KeyP' || e.code === 'Escape') onPause?.();
    syncKeyboardSteer();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') input.fire = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.boost = false;
    syncKeyboardSteer();
  });
  window.addEventListener('blur', clearInput);
}

function syncKeyboardSteer() {
  if (joyPointer !== null) return;
  input.steerX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
    - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  input.steerY = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
    - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.brake = keys.has('KeyB') || keys.has('ControlLeft');
}
