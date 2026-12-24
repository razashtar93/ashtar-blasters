// Third-person chase camera math (pure, unit-testable; world.js applies it).
//
// Raz's spec (playtest 2026-12-24, v3.0.1 felt "1D / first-person-wrong"):
// the phone screen is a stable frame. The SHIP moves inside that frame
// first — offsetting and banking toward the steer input — and only then
// does the frame itself follow, like a range/deadzone window trailing
// behind the ship. The old camera locked its look direction rigidly to
// the ship's heading, so the whole world rotated around a ship that was
// always dead-center.
//
// How it works here:
//  - Camera heading (yaw/pitch) has a deadzone around the ship heading:
//    small heading changes do not move the frame at all, so the ship is
//    seen turning/banking inside a still frame.
//  - Past the deadzone the heading springs toward the deadzone EDGE (not
//    the center), so during a sustained turn the frame rotates gradually
//    while the ship stays visibly offset toward the turn.
//  - A smoothed steer offset shifts the look target opposite the stick,
//    pushing the ship toward the side/top/bottom of the frame it is
//    steering to, proportional to input.
//  - Camera pitch follows only a fraction of ship pitch, so climbing and
//    diving tilt the horizon gently instead of swinging the whole screen.

export const CHASE = {
  yawDeadzone: 0.18,     // rad of heading error the frame ignores (~10 deg)
  pitchDeadzone: 0.12,
  yawFollowRate: 6.0,    // 1/s spring toward the deadzone edge
  pitchFollowRate: 5.0,
  pitchFollowShare: 0.62, // camera pitches only this share of ship pitch
  posFollowRate: 6.0,    // 1/s spring for camera position
  offsetRate: 7.0,       // 1/s spring for the steer offset
  maxOffsetX: 27,        // world units the ship shifts sideways at full stick
  maxOffsetY: 13,       // world units the ship shifts up/down at full stick
  lookAhead: 58,         // look target distance ahead of the ship
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Shortest signed angle from `from` to `to`, in (-PI, PI].
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

// Move `current` heading toward `target`, but only once the error exceeds
// the deadzone, and then only toward the deadzone edge. Inside the
// deadzone the frame is perfectly still.
export function deadzoneAngleStep(current, target, deadzone, rate, dt) {
  const err = wrapAngle(target - current);
  if (Math.abs(err) <= deadzone) return current;
  const goal = target - Math.sign(err) * deadzone;
  const blend = 1 - Math.exp(-rate * dt);
  return current + wrapAngle(goal - current) * blend;
}

export function createChaseCamera() {
  return {
    yaw: 0, pitch: 0,
    x: 0, y: 40, z: 380,
    offsetX: 0, offsetY: 0,
    lookX: 0, lookY: 0, lookZ: 0,
  };
}

// Hard-reset the frame behind the ship (game start, zone jump, dev jump).
export function snapChaseCamera(cam, player, back = 34, up = 11) {
  cam.yaw = player.yaw;
  cam.pitch = player.pitch * CHASE.pitchFollowShare;
  cam.offsetX = 0;
  cam.offsetY = 0;
  cam.x = player.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * back;
  cam.y = player.y - Math.sin(cam.pitch) * back * 0.55 + up;
  cam.z = player.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * back;
  return cam;
}

// Advance the chase frame one step. `player` needs x/y/z/yaw/pitch and the
// smoothed steerX/steerY from the sim. `opts`: { back, up, portrait }.
// Returns the camera state with position (x/y/z) and look target set.
export function chaseCameraStep(cam, player, dt, opts = {}) {
  const back = opts.back ?? 34;
  const up = opts.up ?? 11;
  const step = clamp(dt, 0, 0.05);

  // 1) Frame heading: deadzone + spring to the edge (ship turns in-frame).
  cam.yaw = deadzoneAngleStep(cam.yaw, player.yaw,
    CHASE.yawDeadzone, CHASE.yawFollowRate, step);
  cam.pitch = deadzoneAngleStep(cam.pitch, player.pitch * CHASE.pitchFollowShare,
    CHASE.pitchDeadzone, CHASE.pitchFollowRate, step);

  // 2) Steer offset: ship drifts toward the stick inside the frame.
  const maxX = opts.portrait ? CHASE.maxOffsetX * 0.72 : CHASE.maxOffsetX;
  const blendOff = 1 - Math.exp(-CHASE.offsetRate * step);
  cam.offsetX += (clamp(player.steerX || 0, -1, 1) * maxX - cam.offsetX) * blendOff;
  cam.offsetY += (clamp(player.steerY || 0, -1, 1) * CHASE.maxOffsetY - cam.offsetY) * blendOff;

  // 3) Camera position: behind the ship along the CAMERA heading (not the
  //    ship heading), spring-smoothed so the frame trails, never snaps.
  const tx = player.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * back;
  const ty = player.y - Math.sin(cam.pitch) * back * 0.55 + up;
  const tz = player.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * back;
  const blendPos = 1 - Math.exp(-CHASE.posFollowRate * step);
  cam.x += (tx - cam.x) * blendPos;
  cam.y += (ty - cam.y) * blendPos;
  cam.z += (tz - cam.z) * blendPos;

  // 4) Look target: ahead along the camera heading, shifted opposite the
  //    steer offset so the ship sits off-center toward its steer side.
  const fwdX = -Math.sin(cam.yaw) * Math.cos(cam.pitch);
  const fwdY = Math.sin(cam.pitch);
  const fwdZ = -Math.cos(cam.yaw) * Math.cos(cam.pitch);
  const rightX = Math.cos(cam.yaw);
  const rightZ = -Math.sin(cam.yaw);
  cam.lookX = player.x + fwdX * CHASE.lookAhead - rightX * cam.offsetX;
  cam.lookY = player.y + fwdY * CHASE.lookAhead + 3 - cam.offsetY;
  cam.lookZ = player.z + fwdZ * CHASE.lookAhead - rightZ * cam.offsetX;
  return cam;
}
