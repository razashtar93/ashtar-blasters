# Ashtar Blasters: Bubbles of Steel

A family web game inspired by *Blip & Blop: Balls of Steel*, rebuilt
kid-friendly: bubble blasters instead of guns, enemies poof into stars,
and bosses surrender from tickling and laughter. The nephews and nieces
are the heroes, the grown-ups of the family are the bosses, and Sansa
the caped dog always shows up to help.

The game itself is in Hebrew (right-to-left), because the kids play it.
Everything development-facing — code, comments, commits, this README —
is in English.

Current state: playable demo. The secondary characters are drawn
(dancing bears, a smurf-like biker gang, a space-ranger lookalike, a
lion cub); since v2.0.0 heroes, bosses and Sansa use cartoon sprites
drawn from family photos (`assets/heroes/`, `assets/bosses/`,
`assets/sansa.png`), with the old template figures as a loading
fallback. Source photos are never committed
to this repository — only the drawn characters go in.

## How to play

Clone the repo first, then run a local server from inside the game folder:

```bash
git clone https://github.com/razashtar93/ashtar-blasters.git
cd ashtar-blasters
python3 -m http.server 8000
# then open http://localhost:8000
```

Running the server from any other folder serves that folder instead of the game.

On a phone, landscape works best. Controls:

- **Left stick** — move; push up to jump (kangaroo marker), down to crouch.
- **Right stick** — aim and hold to fire bubbles.
- **Dash button** — quick burst with brief invulnerability, for dodging
  boss attacks.
- **Keyboard** — arrow keys to move/jump/crouch, Space to fire, Shift to dash.

Pick a hero, then either the full campaign (Ohad → Eitan → Raz, with a
portal between levels) or a single level, a difficulty (from "small
kids", where the boss cannot take hearts, up to "legendary"), and a
game length. Sansa arrives on her own and crashes into enemies; a
hidden meter occasionally reveals a ball-rain button that clears the
screen. Bosses are named by family relation for the selected hero
("Dad Eitan", "Uncle Ohad", …).

For true fullscreen on iPhone: Share → Add to Home Screen, then launch
from the icon (iOS Safari has no element fullscreen API).

## Architecture

No build step, no dependencies: plain ES modules served as static
files (GitHub Pages). Content is data; the engine does not change when
a family member is added — a new hero, boss or level is a new record
in `src/config.js`.

| File | Responsibility |
| --- | --- |
| `index.html` | Page shell, menu/settings markup, all CSS (including the iOS anti-zoom and fake-fullscreen rules) |
| `src/config.js` | All game content as data: heroes, levels, bosses, difficulties, modes, pickups, family-relation names, level layout builder |
| `src/state.js` | Shared mutable state (menu selection, running game, dev flags) and canvas constants |
| `src/storage.js` | `localStorage` persistence: best score, wins, unlocked level, sound/music/vibration settings |
| `src/audio.js` | Synthesized WebAudio sound effects; per-level music via an `HTMLAudioElement` playing recorded loops from `assets/music/` (media playback sounds on iPhone even with the silent switch on, unlike WebAudio) |
| `src/input.js` | Keyboard state, touch sticks, dash button, iOS gesture/zoom guards |
| `src/ui.js` | DOM UI: menu building, settings modal + dev-mode panel, fullscreen toggle, hidden ball-rain button |
| `src/engine.js` | Gameplay simulation: player, enemies, boss attacks, Sansa, pickups, projectiles, win/lose |
| `src/render.js` | Canvas drawing: parallax background, entities, HUD, win/lose screens |
| `src/main.js` | Composition root: wires the modules together and runs the frame loop |
| `assets/` | Character and enemy sprites (PNG with transparency) and per-level music loops (`assets/music/*.ogg`) |
| `tests/` | Node test suite (see below) |

Dependency direction is one-way, with no import cycles:
`config` ← `state`, `storage` ← `audio`, `ui`, `render`, `engine` ←
`main`. Where the UI needs engine or audio actions (dev-mode buttons,
ball rain), `main.js` injects them as dependencies instead of the UI
importing the engine.

Two invariants worth knowing before touching the code:

- **Saved progress loads before the menu.** `storage.js` reads
  `localStorage` at import time, and module imports evaluate before
  `main.js` calls `buildMenu()`. Reading it later once crashed the
  menu on load; a regression test guards this.
- **Boss defeat is centralized** in `engine.defeatBossIfDead()`, so
  every damage source (bubbles, ball rain) triggers the portal or
  victory instead of leaving a boss standing at zero HP.

## Music credits

Per-level background music (since v2.1.0) is public-domain classical
recordings from Musopen / Wikimedia Commons, trimmed to
loudness-normalized ~45-second loops in `assets/music/`. Both the
compositions and the recordings are public domain, so no credit is
legally required; this list is a courtesy:

- Ohad's level — Rossini, *William Tell* Overture finale
  (`assets/music/rossini-loop.ogg`)
- Eitan's level — Vivaldi, *Summer* (The Four Seasons), III. Presto
  (`assets/music/vivaldi-loop.ogg`)
- Raz's level — Beethoven, Symphony No. 5, I. Allegro con brio
  (Musopen recording, `assets/music/beethoven5-loop.ogg`)

Music plays through an `HTMLAudioElement`, not WebAudio, because iOS
mutes WebAudio when the iPhone silent switch is on while
media-element playback still sounds. Sound effects remain
synthesized WebAudio, so the silent switch still mutes those.

## Development

Serve the folder with any static server (above) and edit. There is no
bundler; the browser loads the ES modules directly.

### Tests

```bash
node --test
```

The suite covers game content and balance (`tests/config.test.js`),
world layout and boss behavior (`tests/world.test.js`), UI/iOS
regressions (`tests/ui.test.js`), the module structure and version
consistency (`tests/modules.test.js`), and a headless smoke test that
actually executes the page scripts — menu, Play, gameplay frames, dev
win, back to lobby (`tests/smoke.test.js`). Run the full suite before
every publish; add a regression test with every bug fix.

### Versioning

Semantic versioning, `MAJOR.MINOR.PATCH`: major for a big change
(e.g. real character sprites), minor for features, patch for bug
fixes and balance. Every published change bumps the version in **all**
of these places, and a test enforces that they match:

1. The small version label on the opening screen (`index.html`).
2. The `?v=X.Y.Z` cache-bust query on the `main.js` script tag.
3. The `?v=X.Y.Z` query on every relative module import under `src/`,
   so phones cannot mix a new entry point with stale cached modules.

The link sent to players also carries `?v=X.Y.Z`, so the build on
screen can be verified at a glance.

### Publishing

The game is hosted on GitHub Pages from the `main` branch root.
Publishing is a deliberate, approved step: prepare and test locally
first, then push. Expect Pages and phone caches to lag a publish by a
few minutes — reload until the on-screen version label matches the
new build before asking anyone to retest. A home-screen shortcut is a
cached copy of the same site and may need to be closed and reopened.
