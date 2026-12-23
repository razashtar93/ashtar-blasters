import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
// The engine is split into modules under src/; source-level checks
// run against all of them concatenated.
const js = readdirSync(new URL("../src/", import.meta.url))
  .filter(f => f.endsWith(".js")).sort()
  .map(f => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"))
  .join("\n");

test("every element id used in JS exists in the HTML", () => {
  const used = [...js.matchAll(/getElementById\("([^"]+)"\)/g)].map(m => m[1]);
  assert.ok(used.length > 5);
  for (const id of new Set(used)) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id} in index.html`);
  }
});

test("anti-zoom protections are in place for iOS", () => {
  assert.match(html, /user-scalable=no/);
  assert.match(html, /touch-action:none/);
  assert.match(html, /-webkit-touch-callout:none/);
  assert.match(js, /gesturestart/);
  assert.match(js, /e\.touches\.length > 1/); // pinch block
  assert.match(js, /lastTouchEnd/); // double-tap block
  assert.match(js, /contextmenu/);
});

test("menu stays scrollable and tappable despite the anti-zoom lock", () => {
  // Portrait menu is taller than the stage: touchmove must not block its scroll.
  assert.match(js, /touchmove[\s\S]*?!e\.target\.closest\("#menu"\)/);
  // A quick hero-then-Play tap must not lose its click to the double-tap block.
  assert.match(js, /lastTouchEnd < 350 && !e\.target\.closest\("#menu"\)/);
  assert.match(html, /#menu \{ touch-action:pan-y; \}/);
});

test("fullscreen has a CSS fallback for iPhone Safari", () => {
  assert.match(html, /fake-fullscreen/);
  assert.match(js, /classList\.toggle\("fake-fullscreen"\)/);
  assert.match(js, /webkitRequestFullscreen/);
});

test("aim stick and movement controls exist", () => {
  for (const id of ["moveStick", "moveKnob", "btnDash", "aimStick", "aimKnob", "play", "fsBtn"])
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  assert.match(js, /touch\.aiming/);
});

test("sprite assets referenced by the game exist on disk", () => {
  for (const name of ["bear", "smurf-biker", "space-ranger", "lion"])
    assert.ok(existsSync(new URL(`../assets/${name}.png`, import.meta.url)), name);
});

test("cartoon family sprites exist and are wired into config and render", async () => {
  const { HEROES, LEVELS, SANSA_SPRITE } = await import("../src/config.js");
  for (const hero of HEROES) {
    assert.match(hero.sprite, /^assets\/heroes\/[a-z]+\.png$/, hero.id);
    assert.ok(existsSync(new URL(`../${hero.sprite}`, import.meta.url)), hero.sprite);
  }
  for (const level of LEVELS) {
    assert.match(level.bossSprite, /^assets\/bosses\/[a-z]+\.png$/, level.id);
    assert.ok(existsSync(new URL(`../${level.bossSprite}`, import.meta.url)), level.bossSprite);
  }
  assert.ok(existsSync(new URL(`../${SANSA_SPRITE}`, import.meta.url)), SANSA_SPRITE);
  // Menu cards show the hero sprite; gameplay flips by facing and
  // keeps the template as a loading fallback.
  assert.match(js, /heroImg/);
  assert.match(js, /drawSprite\(state\.game\.hero\.sprite[^)]*state\.game\.face < 0\)/);
  assert.match(js, /drawSprite\(state\.game\.level\.bossSprite/);
  assert.match(js, /drawSprite\(SANSA_SPRITE/);
  assert.match(js, /drawTemplate/);
  assert.ok(!js.includes("טמפלייט, תמונה בהמשך"), "template placeholder text is gone");
});

test("movement stick is on the left, aim stick on the right", () => {
  assert.ok(html.indexOf('id="moveCtl"') < html.indexOf('id="aimCtl"'));
});

test("menu defaults to full campaign, specific level is single-level", () => {
  assert.match(js, /selCampaign = true/);
  assert.match(js, /משחק מלא/);
  assert.match(js, /selCampaign && idx < LEVELS\.length - 1/);
});

test("dash button exists for dodging boss attacks", () => {
  assert.ok(html.includes('id="btnDash"'));
  assert.match(js, /dashUntil/);
  assert.match(js, /warnUntil/); // falling notes are telegraphed
});

test("version label in menu matches the script cache-bust version", () => {
  const label = html.match(/גרסה (\d+\.\d+\.\d+)/);
  const script = html.match(/main\.js\?v=([\d.]+)/);
  assert.ok(label && script);
  assert.equal(label[1], script[1]);
});

test("hidden ball-rain button appears when meter is full", () => {
  assert.ok(html.includes('id="sansaBtn"'));
  assert.ok(!html.includes('id="sansaFill"'));
  assert.match(js, /sansaMeter >= 100/);
  assert.match(js, /summonSansa/);
});

test("sound effects and settings panel exist", () => {
  assert.ok(html.includes('id="settingsBtn"'));
  assert.ok(!html.includes('id="muteBtn"')); // no in-game sound button hiding the game
  assert.match(js, /unlockAudio/); // iOS audio unlock on gesture
  assert.match(js, /function sfx/);
  for (const kind of ["shoot", "hit", "pickup", "hurt", "jump", "dash", "win"])
    assert.ok(js.includes(`sfx("${kind}")`), kind);
});

test("Sansa button is hidden on the menu, shown in game", () => {
  assert.match(html, /id="sansaBtn" style="display:none"/);
  assert.match(js, /sansaBtn"\)\.style\.display = "block"/);
});

test("progress, best score and confetti victory screen are saved/shown", () => {
  assert.match(js, /ab-best/);
  assert.match(js, /ab-unlocked/);
  assert.match(js, /spawnConfetti/);
  assert.match(js, /שיא חדש/);
});

test("saved progress is initialized before the menu first reads it", () => {
  // Regression: buildMenu() reads save.best, so save must be
  // initialized before the first buildMenu() call or the whole
  // script dies and Play never works. ES module imports evaluate
  // before the importing module body, so as long as ui.js imports
  // save from storage.js, it exists before main.js calls buildMenu().
  const storage = readFileSync(new URL("../src/storage.js", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
  const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  assert.match(storage, /export const save = \{/);
  assert.match(ui, /import \{ save, settings, saveSetting \} from "\.\/storage\.js/);
  assert.match(main, /import \{ buildMenu,.*\} from "\.\/ui\.js/);
  assert.ok(main.indexOf("buildMenu();") > main.indexOf('from "./ui.js'));
});

test("victory confetti actually falls", () => {
  assert.match(js, /state\.game\.won && state\.game\.confetti[\s\S]*?c\.y \+= c\.vy \* dt/);
});

test("settings is a popup modal with close X; Raz throws consoles", () => {
  assert.ok(html.includes('id="settingsModal"'));
  assert.ok(html.includes('id="settingsClose"'));
  assert.match(js, /CONSOLES/);
  assert.ok(js.includes("🎮") && js.includes("💻"));
});

test("only Raz throws consoles; Eitan throws bike gear, bosses named by relation", () => {
  assert.match(js, /BIKE_GEAR/);
  assert.match(js, /state\.game\.level\.id === "eitan" \? BIKE_GEAR : CONSOLES/);
  assert.ok(!js.includes("level.bossName}"), "menu/HUD must use relationName, not bossName");
  assert.match(js, /relationName\(state\.game\.hero, state\.game\.level\)/);
});

test("final boss level music is the Beethoven recording", () => {
  assert.match(js, /beethoven5-loop\.ogg/);
  assert.ok(!js.includes("startEpicMusic"), "synthesized epic music is gone");
});

test("how-to-play hint does not overlay the menu (it lives in settings)", () => {
  assert.ok(!html.includes('id="hint"'));
  assert.ok(html.includes("איך משחקים"));
});

test("iOS fullscreen PWA meta + audio unlock buffer + test sound", () => {
  assert.ok(html.includes("apple-mobile-web-app-capable"));
  assert.ok(html.includes('id="testSound"'));
  assert.match(js, /createBuffer/);
});

test("fake fullscreen keeps menu and controls above the canvas", () => {
  assert.match(html, /body\.fake-fullscreen #menu/);
  assert.match(html, /z-index:60/);
});

test("touch controls hide on win/lose score screen", () => {
  assert.match(html, /id="controls" dir="ltr" style="display:none"/);
  assert.ok(js.includes('getElementById("controls").style.display = "none"'));
});

test("title lives inside opaque menu, not behind it", () => {
  assert.match(html, /background:rgb\(10,6,35\)/);
  assert.ok(html.indexOf('id="menu"') < html.indexOf("<h1"));
});

test("settings modal is fixed with dark backdrop; portrait controls shrink", () => {
  assert.match(html, /#settingsModal \{ position:fixed/);
  assert.match(html, /orientation:portrait/);
});

test("dev mode panel with QA shortcuts exists in settings", () => {
  for (const id of ["devToggle", "devUnlock", "devBoss", "devWin", "devLose", "devGod", "devSansa"])
    assert.ok(html.includes(`id="${id}"`), id);
});

test("dev shortcuts work from the menu, where settings are reachable", () => {
  // Sansa meter: no game exists yet in the menu, so it must pend to next game.
  assert.match(js, /devSansaPending = true/);
  assert.match(js, /sansaMeter: state.devSansaPending \? 100 : 35/);
  // Unlock must leave the continue button visible, not hide it.
  assert.match(js, /save\.unlocked = LEVELS\.length - 1/);
  // Win/lose shortcuts stop the level music like a real ending does.
  assert.match(js, /state\.game\.won = true; stopMusic\(\); spawnConfetti/);
  assert.match(js, /state\.game\.over = true; stopMusic\(\)/);
  // God mode is visible in-game so it is never left on by accident.
  assert.match(js, /מצב מפתח: חסינות פועלת/);
});

test("movement stick left, aim right, ball-rain hidden button, random Sansa", () => {
  assert.ok(html.indexOf('id="moveStick"') < html.indexOf('id="aimStick"'));
  assert.ok(html.includes("🦘"));
  assert.match(js, /ballRain/);
  assert.match(js, /sansaTimer/);
  assert.match(js, /bark/);
});

test("ball rain can finish a boss; kangaroo jump marker is high-contrast", () => {
  // Boss defeat is centralized and the ball-rain handler calls it, so a
  // finishing ball rain opens the portal / victory instead of leaving hp<=0.
  assert.match(js, /function defeatBossIfDead\(\)/);
  assert.ok((js.match(/defeatBossIfDead\(\);/g) || []).length >= 2);
  // The 🦘 sits on a bright badge so kids can actually see the jump direction.
  assert.match(html, /\.stickUp \{[^}]*background:rgba\(250,204,21/);
  // Dev shortcut is named for what it fills now: the hidden ball meter.
  assert.ok(html.includes("⚽ מד כדורים מלא"));
});

test("per-level music is recorded loops via HTMLAudio, not WebAudio synth", () => {
  // iOS mutes WebAudio with the silent switch on; media-element
  // playback still sounds, so music must go through new Audio().
  assert.match(js, /new Audio\(\)/);
  assert.match(js, /musicEl\.loop = true/);
  assert.match(js, /rossini-loop\.ogg/);
  assert.match(js, /vivaldi-loop\.ogg/);
  assert.ok(!js.includes("const MUSIC"), "synthesized music patterns are gone");
});

test("menu centres on large screens; version label stays readable", () => {
  // Desktop QA (v1.18.0): menu content sat at the top with the bottom
  // half of a wide screen empty, and the version label was dim.
  assert.match(html, /@media \(min-width:700px\) and \(min-height:640px\) \{\s+#menu \{ display:flex; flex-direction:column; justify-content:safe center; \}/);
  assert.match(html, /#version \{[^}]*opacity:\.9; background:rgba\(10,6,35,\.72\)/);
  // Returning to the lobby must not force display:block over the flex layout.
  assert.ok(!js.includes('menu.style.display = "block"'));
});

test("portrait menu fills the viewport, not the 16:9 stage strip", () => {
  // In portrait the stage is only as tall as the 16:9 canvas, so a menu
  // bound to it squeezes hero/level/difficulty choices into a short
  // scroll box while most of the phone screen stays empty. The menu
  // must go full-viewport in portrait, below the settings modal
  // (z-index 70), with the version label moved clear of the Play bar.
  assert.match(html, /@media \(orientation:portrait\) \{[^}]*#menu \{ position:fixed; inset:0; z-index:60;/s);
  assert.match(html, /#version \{ bottom:auto; top:8px; \}/);
});
