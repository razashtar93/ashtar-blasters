# Neon Strike — Design Document

## Concept
**Neon Strike: Operation City Core** (ניאון סטרייק: מבצע ליבת העיר) is an original
3D first-person shooter for the browser. A rogue city-management AI called
**VEX** has seized the power core of a neon coastal city and turned its service
drones hostile. The player is a lone strike agent dropped into three districts
to shut VEX down district by district. Tone: grown-up, fast, CoD-style gunplay;
enemies are machines that spark and break apart — no gore.

## Player fantasy
Move fast, aim true, chain kills, use the EMP pulse when surrounded, and always
know the next objective. Every mission mixes shooting with a job to do
(activate relays, recover power cells, drop a shield) so it never feels like
"stand in an arena and shoot waves".

## Missions
1. **Rooftop Dawn** (גגות השחר) — sunrise rooftops above the city.
   Clear scout drones, then activate two relay towers (channel while guards
   attack), then hold the roof against rushers and a sentinel.
2. **Metro Depths** (מעמקי המטרו) — dark teal tunnels, tighter sightlines.
   Recover 4 stolen power cells scattered through the tunnels, open the
   security gate, then clear turret nests.
3. **Skyport Finale** (נמל השמיים) — sunset landing pad.
   Clear the pad, drop the core shield at its terminal, then fight the
   **TITAN** core guardian: a huge mech with burst fire, missile barrages,
   a charge attack, and drone summons below half health.

Campaign plays missions in order; any unlocked mission can be replayed.
Progress, best score and settings persist in localStorage.

## Enemies (distinct behaviour, not reskins)
- **Scout drone** — hovers, strafes sideways, fires single bolts. Fragile.
- **Rusher** — ground bot that sprints at the player and melees. Fast, weak.
- **Sentinel** — heavy walker, slow, 3-round bursts, lots of health.
- **Turret** — fixed nest, telegraphed charged shot (glowing eye + beep).
- **TITAN (boss)** — phased: bursts → missile barrage (red ground markers)
  → charge; summons scouts under 50% HP.

## Weapons & abilities
1. **Pulse rifle** — full-auto, balanced.
2. **Scatter blaster** — 6-pellet shotgun, devastating up close.
3. **Rail lance** — slow, huge damage, pierces, ADS zoom matters most.
- **EMP pulse** (Q / ⚡ button): stuns nearby enemies, clears enemy bolts,
  12 s cooldown shown on the button.
- Pickups: health, ammo, overcharge (double damage, 10 s).
- Headshots (upper hit zone) deal double damage; hit markers + kill confirm.

## Controls
- Desktop: WASD, pointer-lock mouse, click fire, right-click ADS zoom,
  R reload, Shift sprint, Space jump, 1/2/3 weapons, Q EMP, Esc pause.
- Phone: left virtual stick (push fully to sprint), drag right half to look,
  separate fire / jump / reload / weapon / EMP / pause buttons.
  **Layout rules learned the hard way:** every fixed element is offset by
  `env(safe-area-inset-*)` so nothing slides under the notch/front camera;
  touch buttons sit on a spaced grid with gaps and never overlap each other
  or the HUD boxes; the canvas uses `100dvh` and the renderer resizes on
  rotation. Verified by screenshots at iPhone landscape/portrait sizes.

## Architecture
Static site, no build step. Three.js r160 (MIT) vendored in `vendor/`,
loaded via import map — no CDN dependence.

```
config  (all content as data: missions, enemies, weapons, tuning)
logic   (pure rules: damage, scoring, waves, objective flow)  <- unit tested
state   (shared mutable runtime state)
storage (localStorage: progress, best score, settings)
audio   (WebAudio synth SFX + synthwave loop, no audio files)
input   (keyboard/mouse/pointer-lock + touch sticks/buttons)
world   (Three.js scene building per mission: arena, props, sky)
engine  (simulation: player, enemies AI, projectiles, objectives, boss)
ui      (menus, HUD, banners, touch layout wiring)
main    (composition root + frame loop only)
```
Dependencies point one way: `config <- logic <- state/storage/audio/input/
world/engine/ui <- main`. UI/engine cross-calls are injected from `main`.
Content is data: a new mission or enemy is a record in `config.js`, not an
engine change. Player-facing text is Hebrew; development material is English.

## Testing & QA
- `node --test`: pure-logic tests, module-structure tests (files exist,
  acyclic imports, version consistency, safe-area CSS present, touch-button
  grid spacing constants), and a headless smoke test that executes the page
  scripts in a DOM harness.
- Headless Chromium screenshots (local server) at iPhone landscape
  (844×390), iPhone portrait (390×844) and desktop (1280×720): menu,
  gameplay HUD with touch controls, boss, victory. QA entry points:
  `?qa=game|boss|win&touch=1` auto-start states for screenshots.
