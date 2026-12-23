# Ashtar Blasters FPS — Design & Architecture

A 3D first-person, Call-of-Duty-style take on the family game
"אשתר בלסטרס: בועות של פלדה". More grown-up gameplay (aim, cover,
waves, boss phases, weapons), same family humour: bubble blasters,
enemies poof into stars, bosses surrender laughing. No gore.
Game text is Hebrew; all development material is English.

## Player experience

- Pick a hero (each nephew/niece, with a real gameplay perk), a mission,
  and a difficulty. Campaign runs Ohad → Eitan → Raz with score carried over.
- Each mission: clear waves in a themed 3D arena (cover crates, platforms,
  props), then the boss enters with a health bar, distinct attacks and a
  second phase that summons helpers. Sansa the caped dog dives in when
  you are about to fall, and can be called with a charged meter.
- Desktop: WASD + mouse pointer-lock, click fire, R reload, Shift sprint,
  Space jump, 1/2/3 weapons, Esc pause.
- Phone: left virtual stick moves, drag right side to look, big FIRE
  button, jump / reload / weapon / Sansa buttons. Landscape recommended.
  Every fixed control/HUD element adds `env(safe-area-inset-*)` to its
  offset (viewport-fit=cover) and touch buttons sit on the spaced
  `TOUCH_LAYOUT` grid from config, mirrored in CSS; a test parses the CSS
  and asserts grid match + no overlap at 844x390 and 390x844 with insets.
- Characters: Pixar-style drawn sprites in `fps/assets/` — hero/mission
  cards, HUD hero/boss portraits, Sansa button, and in-scene billboards
  (`THREE.Sprite`) for bosses and Sansa, primitive models as fallback.
- HUD: crosshair with hit marker, health bar, ammo, score, wave banner,
  boss bar, damage vignette, minimap-free (arenas are readable).

## Missions

1. **Ohad — Rock Stage Living Room.** Dancing bears. Boss: power-chord
   shockwaves you jump, falling music notes with warning rings.
   Music: Rossini, William Tell finale (public domain recording).
2. **Eitan — Biker Road.** Smurf-like bikers who charge and throw
   confetti bombs. Boss: motorcycle charge arcs across the arena —
   sidestep or jump; throws tires/helmets.
   Music: Vivaldi, Summer "Storm" (public domain recording).
3. **Raz — Toy Fort (final boss).** Space rangers dive, lion cubs pounce.
   Boss: console/computer barrage, summons everyone in phase 2,
   rule-change briefly reverses movement (not on small difficulty).
   Music: Beethoven, Symphony No. 5 (public domain recording).

Music streams from Wikimedia Commons (Musopen / public-domain recordings,
see `src/config.js` for sources); synthesized SFX via WebAudio.
If streaming fails the game stays playable silently.

## Architecture

Static site, no build step. Three.js (MIT) vendored in fps/vendor/ (pinned 0.160.0) via import map.
ES modules, one-way dependencies, content as data:

```
config.js   heroes / missions / enemies / weapons / difficulties (data)
logic.js    pure rules: damage, waves, AI step, collision, scoring (tested)
state.js    shared mutable state + settings shape
storage.js  localStorage progress/settings (loads before menu)
audio.js    WebAudio SFX + streamed music loop with seek window
input.js    keyboard/mouse pointer-lock + touch sticks -> one input snapshot
world.js    Three.js scene: arena, props, character models, effects
engine.js   simulation: player, enemies, boss, projectiles, pickups, win/lose
ui.js       Hebrew menus, HUD, pause, end screens (DOM)
main.js     composition root: wires modules, frame loop (small)
```

Rules: `logic.js` never touches DOM/Three; `world.js` never mutates game
state; `ui.js` receives callbacks injected by `main.js`; adding a hero,
enemy or mission is a new record in `config.js`, not engine surgery.

## Testing

`node --test fps/tests/` — pure-logic tests, module-structure tests
(acyclic imports, version consistency), safe-area/touch-layout and
character-asset tests, and a headless DOM smoke test
that boots the page scripts with Three.js stubbed, starts a mission,
simulates frames, and reaches victory/defeat screens.
The 2D game suite (`node --test tests/`) must stay green; the FPS lives
in `fps/` and only adds one menu link to the 2D game.
