# Starfighter: Guardians of the Planet 🚀

A third-person 3D fighter-spaceship game for the phone browser. You fly one
connected campaign across two zones:

1. **Space sector** — starfield, sun, moon, the planet below, an asteroid
   belt to weave through, rogue drones, and finally the capital ship
   *Dreadnought*.
2. **Planet surface** — descend through the gate into a full world: sky,
   ocean, a winding river, forests, desert dunes, snow-capped mountains,
   drifting clouds, an enemy base with turrets and fighters.

Missions chain: clear the belt → descend → silence the ground defenses →
return to orbit → destroy the capital ship. Score, hull/shield, lock-on,
homing missiles, radar, and a free-flight mode after victory.

The game UI is in **English** (Raz's choice for this game). Development
material is English too.

**Version 1.1.0** — shown small in the bottom-left corner of the menu, and
used as the cache-bust (`?v=1.1.0`) on the entry script, the Three.js
vendor bundle and every relative module import. A test fails if any of
these disagree. To bump: update the label in `index.html`, `VERSION` in
`src/config.js`, and every `?v=` in `index.html` and `src/*.js`.

## Run it locally (from a clean machine)

Prerequisites: `git` and `python3` (or any static file server).

```sh
git clone https://github.com/razashtar93/ashtar-blasters.git
cd ashtar-blasters
python3 -m http.server 8000
```

Then open **http://localhost:8000/star-fighter/** — you should see the
STARFIGHTER menu with the ship orbiting in space behind it, and
"Version 1.1.0" in the bottom-left corner.

On the phone, landscape is the primary orientation; portrait is playable
too. Add to home screen for true fullscreen on iPhone.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Steer (push up = climb) | Left joystick | WASD / arrows |
| Fire twin lasers (hold) | 🎯 FIRE | Space |
| Homing missile (needs lock) | 🚀 MISSILE | F |
| Boost (hold) | 🔥 BOOST | Shift |
| Brake | — | B |
| Pause | ❚❚ button | P / Esc |

A red ring around the crosshair means a target is locked; lasers bend
toward it and missiles home on it. The shield recharges after a few
seconds without taking fire.

## Architecture

Modules split by concern, dependencies one-way, no cycles (tested):

- `src/config.js` — content/tuning as data, deterministic terrain + biome
  functions, asteroid field. Shared by sim, renderer and tests so they all
  agree on the same world.
- `src/sim.js` — **pure simulation**: flight model, weapons, enemy AI,
  damage, mission chain, zone transitions. No DOM, no Three.js;
  unit-tested in Node.
- `src/world.js` — Three.js rendering only: both zone scenes (instanced
  trees/asteroids/clouds/stars), ship and enemy models built from
  primitives, projectile/particle pools, chase camera, HUD projection.
- `src/gfx.js` — the v1.1.0 graphics kit: procedural textures, shader
  water/sky, billboard clouds, wind sway, baked AO helpers, bloom post.
- `src/input.js` — touch joystick + buttons + keyboard; clears held input
  on touchcancel/blur.
- `src/audio.js` — synthesized WebAudio SFX + recorded music loop.
- `src/ui.js` — menu/settings/pause/end overlays, HUD, markers, radar.
  Actions are injected from `main.js`; it never imports the world.
- `src/state.js`, `src/storage.js` — screen/settings state, localStorage
  save with first-visit/corrupt fallbacks.
- `src/main.js` — small composition root: wires everything, runs the
  frame loop, owns pause-on-interruption and transition fades.
- `vendor/three.module.min.js` — Three.js (MIT), vendored like the sibling
  games so the page works with no build step and no CDN.
- `index.html` — markup + all CSS, including safe-area-inset offsets for
  every fixed control/HUD element.

Invariants worth knowing:

- The sim is the single source of truth; the renderer only reads it.
- Terrain height/biome are pure functions of (x, z) — the mesh, tree
  placement, turret placement and collision all sample the same function.
- Touch controls and HUD show only during gameplay; menus stay scrollable
  (zoom/selection lock is scoped to `body.playing`).
- Hidden tab or lost focus pauses the game and the music; a cancelled
  touch can never leave fire/boost/stick held.
- Pixel ratio is capped (2, or 1.25 on Low / auto-degrade) and heavy
  scenery is instanced, for iPhone performance.

## Graphics (v1.1.0 upgrade)

Built like the professionals do it, within phone-browser limits. Every
texture is **procedural** (generated in code at startup — no external
assets, no licenses to track):

- **PBR materials + baked light probes** — metalness/roughness hulls with
  panel/rivet/grime textures, canopy and boss reflections from
  PMREM-prefiltered environment maps baked once at startup.
- **Baked / precomputed lighting** where nothing moves: ambient occlusion
  baked into terrain vertex colors (valleys pre-darkened), canopy and
  building bases, window glow baked into an emissive texture. Real-time
  sun shadows only where they matter: a tight shadow camera that follows
  the player on the planet.
- **LOD (level of detail)** — near trees are trunk + two wind-swayed canopy
  layers, far trees are single-cone impostors; near asteroids use a
  noise-displaced detailed mesh, far ones a plain polyhedron; bushes,
  cacti and rocks are distance-culled. Bands live in `src/config.js`
  (`LOD`, `lodLevel`) and are unit-tested. Reassignment runs a few times a
  second, not per frame.
- **Mipmapped detail textures** — terrain grain, rock, foliage and bark
  repeat at close range and prefilter to tiny mips far away, so detail
  appears as you approach without shimmering at distance. Anisotropic
  filtering keeps ground detail readable at grazing angles.
- **Shader water** — animated wave normals, fresnel sky reflection, sun
  glints, and shoreline foam computed from a baked heightmap texture.
- **Sky + atmosphere** — gradient sky shader with sun disc/halo/haze,
  billboard cloud impostors in one instanced draw call, fresnel atmosphere
  shell and a drifting cloud layer on the planet seen from space.
- **Post-processing** — a compact custom bloom pass (bright-pass +
  separable blur at quarter resolution, MSAA half-float scene target),
  ACES tone mapping, subtle vignette and color grade. Off on Low.
- **Particles** — shader point systems for fire/sparks and smoke, pooled
  explosion flashes, laser glow shells, fresnel-faded engine trails.
- **Performance guardrails** — instancing everywhere (~170 draw calls in a
  planet frame, ~95 in the boss frame, measured by the QA harness),
  capped pixel ratio, modest texture sizes, no per-frame allocations in
  hot loops, quality tiers that actually switch effects.

## Audio

Sound effects are synthesized with WebAudio. Music is a recorded loop of
Beethoven's Fifth (`../assets/music/beethoven5-loop.ogg`, public-domain
recording, shared with the sibling games in this repository rather than
duplicated) played as a media file. Serve from the repository root, as
above, so that shared path resolves.
On iPhone the **silent switch mutes the synthesized effects but the
recorded music keeps playing**. Both have toggles in Settings. Audio
starts on the Launch tap (browser gesture policy).

## Settings & dev mode

Settings (gear on the menu, also from pause): music, effects, vibration,
graphics quality (Low / Auto / High; Auto drops to Low once if the frame
rate struggles — Low disables the bloom pass and shadows, cuts pixel ratio
and prop density). The Developer tools section jumps straight to the
planet, the boss, the victory/defeat screens, toggles invincibility and
repairs the ship — used for QA of hard-to-reach screens.

## Tests

```sh
cd ashtar-blasters/star-fighter
node --test
```

25 tests: simulation (flight, lock-on, lasers, missiles, shield/damage,
full mission chain through both zone transitions to victory, terrain and
asteroid collision, enemy fire, biomes), module structure (split, acyclic
imports, pure sim), version consistency, English-only UI, phone-layout
CSS invariants, storage fallbacks, DOM-id coverage, interruption handling
and dev-mode presence.

## Publishing

Static hosting via GitHub Pages from the repo root, like the sibling
games: the game will live at
`https://razashtar93.github.io/ashtar-blasters/star-fighter/?v=1.1.0`.
Publishing needs Raz's approval per push; the new folder is ~1.4 MB
(Three.js vendor + music loop are the big files), so expect the upload to
split into a few approval cards. Upload assets before/with the code that
references them, then reload the published URL until the menu shows
"Version 1.1.0" before asking Raz to test (Pages + phone caches lag).
