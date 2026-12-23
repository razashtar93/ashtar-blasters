// All FPS content as data. Add a hero, enemy or mission by adding a
// record here; the engine does not change. Game text Hebrew, code English.

export const VERSION = "1.1.0";

export const HEROES = [
  { id: "lihan", sprite: "assets/heroes/lihan.png", family: "gal", name: "ליהן", title: "הקפטן", color: 0x2563eb, perk: "ירי מהיר", fireRate: 0.11, speed: 6.4, hp: 100, damage: 1 },
  { id: "emily", sprite: "assets/heroes/emily.png", family: "gal", name: "אמילי", title: "הצלפת", color: 0xdb2777, perk: "נזק כפול, ירי איטי", fireRate: 0.3, speed: 6.0, hp: 100, damage: 2 },
  { id: "romi", sprite: "assets/heroes/romi.png", family: "ohad", name: "רומי", title: "הקופצת", color: 0xf59e0b, perk: "מהירה + קפיצה גבוהה", fireRate: 0.16, speed: 7.4, hp: 90, damage: 1, jump: 1.35 },
  { id: "shili", sprite: "assets/heroes/shili.png", family: "gal", name: "שילי", title: "המגנה", color: 0x7c3aed, perk: "מגן בועה מתחדש", fireRate: 0.17, speed: 6.0, hp: 100, damage: 1, shield: 40 },
  { id: "liron", sprite: "assets/heroes/liron.png", family: "gal", name: "לירון", title: "המרפאה", color: 0x059669, perk: "מתרפאת לאט", fireRate: 0.2, speed: 5.8, hp: 110, damage: 1, regen: 2.2 },
  { id: "ori", sprite: "assets/heroes/ori.png", family: "ohad", name: "אורי", title: "הבועות הענקיות", color: 0x0891b2, perk: "בועות ענקיות, אי אפשר להפסיד", fireRate: 0.26, speed: 5.6, hp: 130, damage: 2, noLose: true },
];

// Pixar-style drawn characters (transparent PNGs in fps/assets/).
// Heroes/bosses carry their sprite path above; Sansa is shared.
export const SANSA_SPRITE = "assets/sansa.png";

// Touch layout grid (px), mirrored in index.html CSS. Offsets are from
// the safe-area edge; CSS adds env(safe-area-inset-*) so no button can
// hide under the notch/front camera. A test asserts the CSS matches
// this grid and that buttons never overlap at iPhone sizes.
export const TOUCH_LAYOUT = {
  fire:   { right: 18,  bottom: 68,  size: 80 },
  jump:   { right: 30,  bottom: 160, size: 56 },
  reload: { right: 122, bottom: 76,  size: 56 },
  weapon: { right: 122, bottom: 144, size: 56 },
  sansa:  { right: 26,  bottom: 224, size: 60 },
  pause:  { right: 12,  top: 8,      size: 56 },
  stick:  { left: 18,   bottom: 84,  size: 124 },
};

export const WEAPONS = [
  { id: "blaster", name: "בלסטר בועות", icon: "🫧", rate: 1, damage: 1, mag: 24, reload: 1.1, spread: 0.012, pellets: 1, speed: 42, auto: true },
  { id: "scatter", name: "מטח קונפטי", icon: "🎉", rate: 2.6, damage: 1, mag: 6, reload: 1.6, spread: 0.09, pellets: 6, speed: 34, auto: false },
  { id: "sniper", name: "רובה צלפים של אמילי", icon: "🎯", rate: 4.5, damage: 5, mag: 5, reload: 1.9, spread: 0.001, pellets: 1, speed: 90, auto: false },
];

export const ENEMIES = {
  bear:        { name: "דוב רוקד", hp: 3, speed: 2.6, damage: 8, score: 100, range: 1.7, color: 0xec4899, scale: 1.05, ranged: false },
  biker:       { name: "אופנוען כחול", hp: 4, speed: 3.6, damage: 10, score: 150, range: 9, color: 0x38bdf8, scale: 0.95, ranged: true, projectile: "🎁" },
  ranger:      { name: "סייר חלל", hp: 5, speed: 3.1, damage: 12, score: 200, range: 11, color: 0x22c55e, scale: 1.0, ranged: true, projectile: "⭐", flies: true },
  lion:        { name: "גור אריות", hp: 3, speed: 4.4, damage: 9, score: 150, range: 1.6, color: 0xf59e0b, scale: 0.8, ranged: false, pounce: true },
};

// Music: public-domain recordings streamed from Wikimedia Commons.
// start/end define the loop window (seconds) inside the full recording.
export const MISSIONS = [
  {
    id: "ohad", bossSprite: "assets/bosses/ohad.png", bossName: "אוהד", bossTitle: "מלך הגיטרה החשמלית", place: "הסלון שהפך לבמת רוק",
    sky: 0x1e1b4b, fog: 0x312e81, ground: 0x451a03, accent: 0xdc2626, bossColor: 0xdc2626,
    enemies: ["bear"], waves: [4, 6, 8], bossHp: 60, summon: ["bear"],
    bossAttacks: ["shockwave", "notes"],
    music: { title: "Rossini — William Tell (public domain)", url: "https://commons.wikimedia.org/wiki/Special:FilePath/Gioachino_Rossini%2C_William_Tell_Overture_(military_band_version%2C_2000).ogg", start: 480, end: 545 },
  },
  {
    id: "eitan", bossSprite: "assets/bosses/eitan.png", bossName: "איתן", bossTitle: "מלך האופנוע", place: "הכביש של כנופיית האופנוענים",
    sky: 0x082f49, fog: 0x0c4a6e, ground: 0x1f2937, accent: 0xf97316, bossColor: 0x111827,
    enemies: ["biker", "biker", "bear"], waves: [5, 7, 9], bossHp: 85, summon: ["biker"],
    bossAttacks: ["charge", "throw"],
    music: { title: "Vivaldi — Summer Storm (public domain)", url: "https://commons.wikimedia.org/wiki/Special:FilePath/The_Modena_Chamber_Orchestra_-_Vivaldi%27s_Summer%2C_RV_315_-_III._Presto.ogg", start: 0, end: 75 },
  },
  {
    id: "raz", bossSprite: "assets/bosses/raz.png", bossName: "רז", bossTitle: "הדוד המצחיק, הבוס האחרון", place: "מבצר הצעצועים של הדוד",
    sky: 0x2e1065, fog: 0x4a044e, ground: 0x3b0764, accent: 0xfacc15, bossColor: 0xf97316,
    enemies: ["ranger", "lion"], waves: [6, 8, 10], bossHp: 120, summon: ["bear", "biker"],
    bossAttacks: ["barrage", "rules"],
    music: { title: "Beethoven — Symphony No. 5 (public domain, Musopen)", url: "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/e6/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_i._allegro_con_brio.ogg/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_i._allegro_con_brio.ogg.mp3", start: 0, end: 70 },
  },
];

export const DIFFICULTIES = {
  small:     { label: "קטנים", enemyHp: 0.6, enemySpeed: 0.7, enemyDamage: 0.25, bossHp: 0.5, playerHp: 1.4 },
  medium:    { label: "בינוניים", enemyHp: 1, enemySpeed: 1, enemyDamage: 0.7, bossHp: 0.8, playerHp: 1.15 },
  big:       { label: "גדולים", enemyHp: 1.4, enemySpeed: 1.2, enemyDamage: 1, bossHp: 1, playerHp: 1 },
  legendary: { label: "אגדי 🔥", enemyHp: 2, enemySpeed: 1.45, enemyDamage: 1.5, bossHp: 1.5, playerHp: 0.9 },
};

export const RELATIONS = {
  gal: { ohad: "דוד אוהד", eitan: "אבא איתן", raz: "דוד רז" },
  ohad: { ohad: "אבא אוהד", eitan: "דוד איתן", raz: "דוד רז" },
};
export function relationName(hero, mission) {
  return (RELATIONS[hero.family] || {})[mission.id] || mission.bossName;
}

export const ARENA = { half: 26, wallH: 5 };
export const PICKUPS = {
  heart: { icon: "❤️", label: "לב", score: 0 },
  star: { icon: "⭐", label: "כוכב", score: 250 },
  rapid: { icon: "⚡", label: "ירי מהיר", score: 0, seconds: 12 },
  shield: { icon: "🛡️", label: "מגן", score: 0 },
};
