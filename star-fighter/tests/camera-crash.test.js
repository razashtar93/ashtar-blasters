import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHASE, wrapAngle, deadzoneAngleStep,
  createChaseCamera, snapChaseCamera, chaseCameraStep,
} from '../src/camera.js?v=3.0.1';
import {
  createSim, stepSim, jumpToPhase, terrainImpact, surfaceHeight,
} from '../src/sim.js?v=3.0.1';

const idle = { steerX: 0, steerY: 0, fire: false, ball: false, throttle: null, throttleDelta: 0 };
function run(sim, input, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) stepSim(sim, input, 1 / 60);
}

// --- Camera: stable frame, ship moves inside it (Raz playtest 2026-12-24) ---

test('camera deadzone: small heading changes do not move the frame at all', () => {
  assert.equal(deadzoneAngleStep(0, 0.1, CHASE.yawDeadzone, CHASE.yawFollowRate, 1 / 60), 0);
  assert.equal(deadzoneAngleStep(0, -0.17, CHASE.yawDeadzone, CHASE.yawFollowRate, 1 / 60), 0);
  // Past the deadzone it moves, but only toward the deadzone edge.
  let yaw = 0;
  for (let i = 0; i < 600; i++) yaw = deadzoneAngleStep(yaw, 1.0, CHASE.yawDeadzone, CHASE.yawFollowRate, 1 / 60);
  assert.ok(Math.abs(yaw - (1.0 - CHASE.yawDeadzone)) < 0.01,
    `frame settles at deadzone edge, ship stays offset (yaw=${yaw})`);
});

test('camera heading lags ship heading in a turn; frame rotates gradually', () => {
  const player = { x: 0, y: 100, z: 0, yaw: 0, pitch: 0, steerX: 1, steerY: 0 };
  const cam = snapChaseCamera(createChaseCamera(), player);
  // Ship yaws right at full rate for 0.5s; camera must lag well behind.
  for (let i = 0; i < 30; i++) {
    player.yaw -= 1.35 / 60;
    player.x += Math.sin(-player.yaw) * 1.4;
    player.z -= Math.cos(player.yaw) * 1.4;
    chaseCameraStep(cam, player, 1 / 60);
  }
  const lag = Math.abs(wrapAngle(player.yaw - cam.yaw));
  assert.ok(lag > CHASE.yawDeadzone * 0.8, `ship visibly turned inside frame (lag=${lag})`);
  assert.ok(Math.abs(cam.yaw) > 0.05, 'frame does follow, just gradually');
  assert.ok(Math.abs(cam.yaw) < Math.abs(player.yaw), 'frame never snaps to ship heading');
});

test('steer offset: ship shifts toward stick side/top inside the frame', () => {
  const mk = (steerX, steerY) => {
    const player = { x: 0, y: 100, z: 0, yaw: 0, pitch: 0, steerX, steerY };
    const cam = snapChaseCamera(createChaseCamera(), player);
    for (let i = 0; i < 90; i++) chaseCameraStep(cam, player, 1 / 60);
    return cam;
  };
  const right = mk(1, 0), left = mk(-1, 0), up = mk(0, 1), down = mk(0, -1), center = mk(0, 0);
  assert.ok(right.offsetX > CHASE.maxOffsetX * 0.85, 'full right stick = max right offset');
  assert.ok(left.offsetX < -CHASE.maxOffsetX * 0.85, 'full left stick = max left offset');
  assert.ok(up.offsetY > CHASE.maxOffsetY * 0.85, 'climb = ship up in frame');
  assert.ok(down.offsetY < -CHASE.maxOffsetY * 0.85, 'dive = ship down in frame');
  assert.ok(Math.abs(center.offsetX) < 0.01 && Math.abs(center.offsetY) < 0.01, 'no stick = centered');
  // Look target shifts opposite the offset, which is what moves the ship
  // across the screen (ship right of center when steering right).
  assert.ok(right.lookX < center.lookX - 8, 'look target shifts left, ship appears right');
  assert.ok(up.lookY < center.lookY - 4, 'look target shifts down, ship appears up');
  // Portrait: smaller sideways offset so the ship stays on the narrow screen.
  const player = { x: 0, y: 100, z: 0, yaw: 0, pitch: 0, steerX: 1, steerY: 0 };
  const camP = snapChaseCamera(createChaseCamera(), player, 50, 16);
  for (let i = 0; i < 90; i++) chaseCameraStep(camP, player, 1 / 60, { back: 50, up: 16, portrait: true });
  assert.ok(camP.offsetX < right.offsetX, 'portrait offset is tighter');
});

test('camera pitch follows only a share of ship pitch (horizon stays calm)', () => {
  const player = { x: 0, y: 100, z: 0, yaw: 0, pitch: 0, steerX: 0, steerY: 1 };
  const cam = snapChaseCamera(createChaseCamera(), player);
  player.pitch = 1.0; // steep climb
  for (let i = 0; i < 300; i++) chaseCameraStep(cam, player, 1 / 60);
  assert.ok(cam.pitch < 0.62, `camera pitch ${cam.pitch} < ship pitch 1.0`);
  assert.ok(cam.pitch > 0.3, 'camera still tilts up some');
});

// --- Terrain crash: explosion + defeat, no ending up inside a mountain ---

test('crash: diving into the ground destroys the ship and ends the game', () => {
  const sim = createSim();
  jumpToPhase(sim, 2);
  sim.events.length = 0;
  Object.assign(sim.player, {
    x: 240, z: -420, y: surfaceHeight(240, -420) + 60,
    pitch: -1.0, yaw: 0, throttle: 1, speed: 120,
  });
  run(sim, idle, 1.5);
  assert.equal(sim.over, 'defeat');
  assert.equal(sim.defeatReason, 'crash');
  assert.equal(sim.player.hull, 0);
  const types = sim.events.map((e) => e.type);
  assert.ok(types.includes('explosion'), 'big explosion on crash');
  assert.ok(types.includes('defeat'), 'defeat event for the end screen');
  assert.ok(sim.events.some((e) => e.type === 'crash' && e.fatal), 'fatal crash event');
  assert.ok(sim.player.y >= surfaceHeight(sim.player.x, sim.player.z),
    'wreck rests on the surface, not inside the terrain');
});

test('crash: head-on into a mountain at speed is fatal (Raz bug)', () => {
  const sim = createSim();
  jumpToPhase(sim, 2);
  // Peak near (-840, 870) rises to ~181; fly level into its slope.
  Object.assign(sim.player, { x: -840, z: 1130, y: 130, pitch: 0, yaw: 0, throttle: 0.8, speed: 100 });
  for (let i = 0; i < 60 * 5 && !sim.over; i++) {
    stepSim(sim, idle, 1 / 60);
    sim.player.pitch = 0; // keep it level, straight into the slope
  }
  assert.equal(sim.over, 'defeat');
  assert.equal(sim.defeatReason, 'crash');
});

test('crash: swept segment cannot tunnel through a peak in one step', () => {
  const hit = terrainImpact(
    { x: -840, y: 130, z: 1000 }, { x: -840, y: 130, z: 740 },
    { x: 0, y: 0, z: -120 });
  assert.ok(hit, 'contact found along the segment');
  assert.ok(hit.fatal, `head-on impact is fatal (${hit.impactSpeed.toFixed(1)} u/s)`);
  assert.ok(hit.z > 740 && hit.z < 1000, 'contact at the slope, not past the peak');
});

test('crash: diving into the sea is fatal; gentle scrape only damages', () => {
  const sea = createSim();
  jumpToPhase(sea, 2);
  Object.assign(sea.player, { x: -1200, z: -1200, y: 70, pitch: -1.1, yaw: 0, throttle: 1, speed: 120 });
  run(sea, idle, 1.5);
  assert.equal(sea.over, 'defeat');
  assert.equal(sea.defeatReason, 'crash');

  const scrape = createSim();
  jumpToPhase(scrape, 2);
  Object.assign(scrape.player, {
    x: 240, z: -420, y: surfaceHeight(240, -420) + 8,
    pitch: -0.15, yaw: 0, throttle: 0, speed: 40,
  });
  const shield0 = scrape.player.shield;
  run(scrape, idle, 0.5);
  assert.equal(scrape.over, null, 'gentle scrape does not end the game');
  assert.ok(scrape.player.shield < shield0, 'scrape still damages');
  assert.ok(scrape.player.y >= surfaceHeight(scrape.player.x, scrape.player.z) + 5,
    'ship rides above the surface after a scrape');
});
