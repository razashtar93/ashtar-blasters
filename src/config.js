// All game content lives here as data. Add a hero, boss or level
// by adding a record — the engine does not change.

export const HEROES = [
  { id: "lihan", sprite: "assets/heroes/lihan.png", family: "gal", name: "ליהן", age: 13, title: "הקפטן", color: "#2563eb", ability: "ירי מהיר כפול", fireRate: 0.16, speed: 300, jump: 620, spread: 1, bubble: 7 },
  { id: "emily", sprite: "assets/heroes/emily.png", family: "gal", name: "אמילי", age: 12, title: "הצלפת", color: "#db2777", ability: "ירי רחב", fireRate: 0.28, speed: 285, jump: 610, spread: 3, bubble: 7 },
  { id: "romi", sprite: "assets/heroes/romi.png", family: "ohad", name: "רומי", age: 7, title: "הקופצת", color: "#f59e0b", ability: "קפיצה כפולה", fireRate: 0.24, speed: 330, jump: 700, spread: 1, bubble: 7, doubleJump: true },
  { id: "shili", sprite: "assets/heroes/shili.png", family: "gal", name: "שילי", age: 6, title: "המגנה", color: "#7c3aed", ability: "מגן בועה", fireRate: 0.26, speed: 275, jump: 600, spread: 1, bubble: 8, shield: true },
  { id: "liron", sprite: "assets/heroes/liron.png", family: "gal", name: "לירון", age: 4, title: "המרפאה", color: "#059669", ability: "לבבות מרפאים", fireRate: 0.34, speed: 260, jump: 580, spread: 1, bubble: 10, healer: true },
  { id: "ori", sprite: "assets/heroes/ori.png", family: "ohad", name: "אורי", age: 3, title: "הבועות הענקיות", color: "#0891b2", ability: "בועות ענקיות", fireRate: 0.4, speed: 250, jump: 560, spread: 1, bubble: 16, noLose: true },
];

// Per-level music: public-domain classical recordings (Musopen /
// Wikimedia Commons), trimmed to loudness-normalized ~45s loops in
// assets/music/. Both the compositions and the recordings are
// public domain, so no credit is legally required; titles are kept
// here (and in README.md) as a courtesy. Music plays through an
// HTMLAudioElement (see audio.js), not WebAudio, so it is audible
// on iPhone even with the silent switch on.
export const LEVELS = [
  {
    id: "ohad", bossSprite: "assets/bosses/ohad.png", bossName: "אוהד", bossTitle: "מלך הגיטרה החשמלית",
    place: "הסלון שהפך לבמת רוק", sky: ["#312e81", "#7c2d12"], ground: "#451a03",
    enemies: ["bear"], bossColor: "#dc2626", bossHp: 95, killsToBoss: 10,
    summon: ["bear"], music: { title: "Rossini — William Tell Overture finale (public domain)", src: "assets/music/rossini-loop.ogg" },
  },
  {
    id: "eitan", bossSprite: "assets/bosses/eitan.png", bossName: "איתן", bossTitle: "מלך האופנוע",
    place: "הכביש של כנופיית הדרדסים", sky: ["#0c4a6e", "#164e63"], ground: "#1f2937",
    enemies: ["smurf-biker", "smurf-biker", "bear"], bossColor: "#111827", bossHp: 130, killsToBoss: 12,
    summon: ["smurf-biker"], music: { title: "Vivaldi — Summer, III. Presto (public domain)", src: "assets/music/vivaldi-loop.ogg" },
  },
  {
    id: "raz", bossSprite: "assets/bosses/raz.png", bossName: "רז", bossTitle: "הדוד המצחיק, הבוס האחרון",
    place: "מבצר הצעצועים של הדוד", sky: ["#4a044e", "#831843"], ground: "#3b0764",
    enemies: ["space-ranger", "lion"], bossColor: "#f97316", bossHp: 185, killsToBoss: 12,
    summon: ["bear", "smurf-biker"], music: { title: "Beethoven — Symphony No. 5, I. Allegro con brio (public domain, Musopen)", src: "assets/music/beethoven5-loop.ogg" },
  },
];

export const DIFFICULTIES = {
  small: { label: "קטנים", enemySpeed: 0.65, enemyHp: 1, lives: 5, bossDamage: 0, bossHpScale: 0.45, enemyCount: 12, lengthScale: 0.8 },
  medium: { label: "בינוניים", enemySpeed: 1, enemyHp: 2, lives: 4, bossDamage: 1, bossHpScale: 0.75, enemyCount: 26, lengthScale: 1.4 },
  big: { label: "גדולים", enemySpeed: 1.3, enemyHp: 3, lives: 3, bossDamage: 1, bossHpScale: 1, enemyCount: 40, lengthScale: 1.9 },
  legendary: { label: "אגדי 🔥", enemySpeed: 1.55, enemyHp: 4, lives: 3, bossDamage: 1, bossHpScale: 1.45, enemyCount: 58, lengthScale: 2.5 },
};

// Short game vs regular game. Regular is about 3x longer; the small-kids
// difficulty is always short.
export const MODES = {
  short: { label: "משחק מקוצר", lengthScale: 1 },
  regular: { label: "משחק רגיל", lengthScale: 3 },
};
export function modeScaleFor(diffKey, modeKey) {
  return diffKey === "small" ? 1 : MODES[modeKey].lengthScale;
}

// Boss HP scales with difficulty: the headline bossHp is the "big kids"
// value, so little kids get a boss fight they can actually finish.
export function bossHpFor(level, diff) {
  return Math.round(level.bossHp * diff.bossHpScale);
}

// Scrolling world layout, as data. The player runs right through a long
// level (MapleStory / Blip & Blop style), the camera follows, enemies
// wait at fixed spots and only aggro when the player comes close, and
// the boss arena at the end locks the camera.
export const WORLD = {
  width: 4400,
  groundY: 470,
  aggroRange: 400,
  bossArenaX: 3560,
};

export function buildLevelLayout(level, diff = DIFFICULTIES.medium, modeKey = "short") {
  const scale = diff.lengthScale * modeScaleFor(
    Object.keys(DIFFICULTIES).find(k => DIFFICULTIES[k] === diff) || "medium", modeKey);
  const width = Math.round(WORLD.width * scale);
  const arenaX = width - 840;
  const platformCount = Math.round(8 * scale);
  const platforms = [];
  const heights = [360, 300, 390, 320, 370, 290, 380, 330];
  for (let i = 0; i < platformCount; i++) {
    platforms.push({ x: 520 + i * ((arenaX - 700) / platformCount), y: heights[i % heights.length], w: 190 });
  }
  const enemyCount = Math.round(diff.enemyCount * (scale > diff.lengthScale ? 1.8 : 1));
  const enemies = [];
  for (let i = 0; i < enemyCount; i++) {
    const kind = level.enemies[i % level.enemies.length];
    const onPlatform = i % 3 === 2;
    const platform = platforms[i % platforms.length];
    const x = onPlatform ? platform.x + 90 : 650 + (i * (arenaX - 900)) / Math.max(1, enemyCount - 1);
    enemies.push({ kind, x, y: onPlatform ? platform.y : WORLD.groundY, homeX: x });
  }
  const pickupKinds = ["star", "power", "heart", "big", "star", "rapid", "heart", "power"];
  const pickupCount = Math.round(pickupKinds.length * Math.min(2.2, scale));
  const pickups = Array.from({ length: pickupCount }, (_, i) => {
    const platform = platforms[i % platforms.length];
    const onPlatform = i % 2 === 0;
    return {
      kind: pickupKinds[i % pickupKinds.length],
      x: onPlatform ? platform.x + 40 : 620 + (i * (arenaX - 900)) / Math.max(1, pickupCount - 1),
      y: onPlatform ? platform.y - 34 : WORLD.groundY - 40,
    };
  });
  return { platforms, enemies, pickups, width, arenaX };
}

export const PICKUPS = {
  star: { emoji: "⭐", label: "כוכב", score: 100 },
  heart: { emoji: "❤️", label: "לב", score: 0 },
  power: { emoji: "🔫", label: "ירי כפול", score: 0, seconds: 14 },
  big: { emoji: "🫧", label: "בועות ענקיות", score: 0, seconds: 14 },
  rapid: { emoji: "⚡", label: "ירי מהיר", score: 0, seconds: 14 },
};

// How each hero calls each boss, by family relation. The kids of
// Gal & Eitan say "אבא איתן" and "דוד אוהד"; the kids of Ohad & Hofit
// say "אבא אוהד" and "דוד איתן". Raz is everyone's uncle.
export const RELATIONS = {
  gal: { ohad: "דוד אוהד", eitan: "אבא איתן", raz: "דוד רז", gal: "אמא גל", hofit: "דודה חופית", shalom: "סבא שלום", hanna: "סבתא חנה" },
  ohad: { ohad: "אבא אוהד", eitan: "דוד איתן", raz: "דוד רז", gal: "דודה גל", hofit: "אמא חופית", shalom: "סבא שלום", hanna: "סבתא חנה" },
};
export function relationName(hero, level) {
  return (RELATIONS[hero.family] || {})[level.id] || level.bossName;
}

export const SANSA_SPRITE = "assets/sansa.png";
