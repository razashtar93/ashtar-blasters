# Neon Strike: Operation City Core

An original 3D first-person shooter that runs in the browser. A rogue
city-management AI called VEX has seized the power core of a neon coastal
city; you are the strike agent sent to take it back, district by district.
Three missions (rooftops at dawn, metro tunnels, skyport finale with the
TITAN boss), five enemy types with distinct behaviour, three weapons, an
EMP pulse ability, pickups, and full desktop + phone controls.
Player-facing text is Hebrew; development material is English.

Live: https://razashtar93.github.io/ashtar-blasters/neon-strike/?v=1.0.1

## How to run

Prerequisites: git and Python 3 (or any static file server). From a clean
machine with no repository yet:

```bash
git clone https://github.com/razashtar93/ashtar-blasters.git
cd ashtar-blasters/neon-strike
python3 -m http.server 8000
# then open http://localhost:8000
```

You should see the Neon Strike menu (Hebrew, neon title, mission cards).
Running the server from any other folder serves that folder instead of the
game. There is no build step and no install step: plain ES modules plus a
vendored copy of Three.js.

## Controls

- Desktop: WASD move, mouse aim (pointer lock), click fire, right-click
  ADS zoom, R reload, Shift sprint, Space jump, 1/2/3 weapons, Q EMP
  pulse, Esc pause.
- Phone: left virtual stick to move (push fully to sprint), drag the right
  half to look, on-screen fire / jump / reload / weapon / EMP / pause
  buttons. Landscape works best. All controls respect the phone safe-area
  insets (notch / front camera) and sit on a spaced grid so they never
  overlap each other or the HUD.

## Architecture

See [DESIGN.md](DESIGN.md) for the full design. Modules by concern, one-way
dependencies, no cycles:

| File | Responsibility |
| --- | --- |
| `src/config.js` | All content as data: missions, enemies, weapons, tuning, touch layout |
| `src/logic.js` | Pure rules: damage, scoring, objectives, collision (unit tested) |
| `src/state.js` | Shared mutable runtime state |
| `src/storage.js` | localStorage progress/settings, loaded before the menu |
| `src/audio.js` | WebAudio synth SFX + synthwave loop (no audio files) |
| `src/input.js` | Keyboard/mouse/pointer-lock + touch stick/buttons |
| `src/world.js` | Three.js scene construction: arenas, props, enemy/gun meshes |
| `src/engine.js` | Simulation: player, enemy AI, projectiles, objectives, boss |
| `src/ui.js` | Menus, HUD, banners, settings |
| `src/main.js` | Composition root + frame loop only |

Three.js r160 (MIT license) is vendored in `vendor/` and loaded through an
import map — no CDN dependence. Music and sound effects are synthesized at
runtime, so there are no audio licenses to track.

## Tests

```bash
node --test
```

Covers pure logic, module structure (acyclic imports, version consistency,
safe-area CSS on every fixed control, touch-button separation), storage
fallbacks, and DOM id wiring. Visual QA is done with headless Chromium
screenshots against a local server at iPhone landscape/portrait and desktop
sizes, using the `?qa=game|boss|win&touch=1` entry points.

## Version and publishing

Semantic versioning. The version lives in `src/config.js` (`VERSION`), the
menu corner label, the `main.js?v=` script tag, and every relative module
import — a test fails if they disagree, so phones cannot mix a new entry
point with stale cached modules. Published via GitHub Pages from the
`razashtar93/ashtar-blasters` repository root; this game lives in the
`neon-strike/` subfolder next to the 2D game and the earlier FPS.
