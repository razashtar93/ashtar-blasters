# Ashtar Blasters FPS

3D first-person version of the family game "אשתר בלסטרס: בועות של פלדה".
Bubble blasters, dancing bears, smurf-like bikers, space rangers and
three family bosses (Ohad, Eitan, Raz). No gore: enemies poof into
stars and bosses surrender laughing. Game text is Hebrew; development
material is English. See [DESIGN.md](DESIGN.md) for design/architecture.

Live: https://razashtar93.github.io/ashtar-blasters/fps/?v=1.1.0
The original 2D game stays at the repo root.

## Controls

- Desktop: WASD move, mouse look (pointer lock), click fire, R reload,
  Shift sprint, Space jump, 1/2/3 weapons, Q call Sansa, Esc pause.
- Phone: left stick move (push far to sprint), drag right side to look,
  🔥 fire, 🦘 jump, 🔄 reload, 🔫 weapon, 🐶 Sansa when the meter is full.
  Landscape works best. All touch controls/HUD respect the safe-area
  insets (notch/front camera) on a spaced grid (`TOUCH_LAYOUT` in
  `src/config.js`, mirrored in CSS, overlap-tested at iPhone sizes).

Heroes, bosses and Sansa use the Pixar-style drawn characters in
`fps/assets/` (heroes/, bosses/, sansa.png): hero/mission cards and HUD
portraits show them, bosses and Sansa appear in the 3D scene as billboard
sprites, with the primitive models as load/failure fallback.

## Run locally

```bash
git clone https://github.com/razashtar93/ashtar-blasters.git
cd ashtar-blasters
python3 -m http.server 8000
# then open http://localhost:8000/fps/
```

Running the server from any other folder serves that folder instead.
You should see the Hebrew hero/mission menu with "גרסה 1.1.0 · FPS".

## Tests

```bash
node --test fps/tests/*.test.js tests/*.test.js
```

## Structure

`src/config.js` content as data · `src/logic.js` pure tested rules ·
`src/state.js` / `src/storage.js` state + persistence ·
`src/audio.js` SFX + streamed music · `src/input.js` desktop + touch ·
`src/world.js` Three.js scene/models · `src/engine.js` simulation ·
`src/ui.js` Hebrew menus/HUD · `src/main.js` composition root.
Dependencies are one-way, no cycles (enforced by tests).

## Credits / licenses

- Three.js (MIT), vendored in fps/vendor/ (pinned 0.160.0) via import map.
- Music: public-domain recordings streamed from Wikimedia Commons —
  Rossini "William Tell" (US Marine Band), Vivaldi "Summer" Presto
  (Modena Chamber Orchestra), Beethoven Symphony No. 5 (Musopen).
  Loop windows are defined in `src/config.js`.
- Version lives in `src/config.js` (`VERSION`), the menu label, and the
  `?v=` cache-bust on the entry script and every relative import;
  a test enforces they match.
