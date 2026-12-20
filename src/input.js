// Input: keyboard state, touch sticks and the iOS anti-zoom guards.
//
// `keys` and `touch` are plain state objects the engine polls every
// frame. initInput() wires all DOM listeners: movement stick (left,
// MapleStory-style: left/right move, up jumps, down crouches), aim
// stick (right, Call-of-Duty style: drag to aim, holding fires),
// dash button, keyboard, and the gesture locks that stop iOS Safari
// from zooming/selecting during play while keeping the menu usable.

export const keys = new Set();
export const touch = { left: false, right: false, jump: false, fire: false, up: false, down: false, dash: false, aimX: 1, aimY: 0, aiming: false };

export function initInput({ canvas, onCanvasTap }) {
  document.addEventListener("contextmenu", e => { if (e.target.closest("#stage")) e.preventDefault(); });
  document.addEventListener("selectstart", e => { if (e.target.closest("#stage")) e.preventDefault(); });
  window.addEventListener("keydown", e => { keys.add(e.key); if (e.key === " ") e.preventDefault(); });
  window.addEventListener("keyup", e => keys.delete(e.key));
  for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick"])
    document.addEventListener(ev, e => { if (e.target.closest("#stage")) e.preventDefault(); }, { passive: false });
  // Lock scrolling/zoom during play, but never inside the menu: in portrait
  // the menu is taller than the stage and must stay scrollable to reach Play.
  document.getElementById("stage").addEventListener("touchmove", e => {
    if (!e.target.closest("#menu")) e.preventDefault();
  }, { passive: false });
  // iOS ignores user-scalable=no: block pinch and double-tap zoom ourselves.
  document.addEventListener("touchstart", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let lastTouchEnd = 0;
  document.getElementById("stage").addEventListener("touchend", e => {
    const now = Date.now();
    // Exempt the menu so a quick hero-then-Play tap still generates its click.
    if (now - lastTouchEnd < 350 && !e.target.closest("#menu")) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  // Call-of-Duty style aim stick: drag the knob to aim, holding it fires.
  {
    const stick = document.getElementById("aimStick");
    const knob = document.getElementById("aimKnob");
    let activeId = null;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
    const handle = e => {
      const r = stick.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const max = r.width / 2 - 10, len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      setKnob(dx, dy);
      touch.aimX = dx / max; touch.aimY = dy / max;
      touch.aiming = len > 12;
      touch.fire = len > 18;
    };
    stick.addEventListener("pointerdown", e => { e.preventDefault(); activeId = e.pointerId; stick.setPointerCapture(activeId); handle(e); });
    stick.addEventListener("pointermove", e => { if (e.pointerId === activeId) handle(e); });
    const end = e => { if (e.pointerId !== activeId) return; activeId = null; touch.fire = false; touch.aiming = false; setKnob(0, 0); };
    stick.addEventListener("pointerup", end);
    stick.addEventListener("pointercancel", end);
  }
  // MapleStory-style movement stick (left): left/right move, up jumps (🦘), down crouches.
  {
    const stick = document.getElementById("moveStick");
    const knob = document.getElementById("moveKnob");
    let activeId = null;
    const handle = e => {
      const r = stick.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const max = r.width / 2 - 10, len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      touch.left = dx < -14; touch.right = dx > 14;
      touch.jump = dy < -22; touch.down = dy > 22;
    };
    stick.addEventListener("pointerdown", e => { e.preventDefault(); activeId = e.pointerId; stick.setPointerCapture(activeId); handle(e); });
    stick.addEventListener("pointermove", e => { if (e.pointerId === activeId) handle(e); });
    const end = e => { if (e.pointerId !== activeId) return; activeId = null; touch.left = touch.right = touch.jump = touch.down = false; knob.style.transform = ""; };
    stick.addEventListener("pointerup", end);
    stick.addEventListener("pointercancel", end);
  }
  for (const [id, key] of [["btnDash", "dash"]]) {
    const el = document.getElementById(id);
    el.addEventListener("pointerdown", e => { e.preventDefault(); touch[key] = true; });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => touch[key] = false);
  }
  canvas.addEventListener("pointerdown", onCanvasTap);
}
