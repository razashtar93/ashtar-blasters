// All game content lives here as data. Add a hero, boss or level
// by adding a record — the engine does not change.

export const HEROES = [
  { id: "lihan", name: "ליהן", age: 13, title: "הקפטן", color: "#2563eb", ability: "ירי מהיר כפול", fireRate: 0.16, speed: 300, jump: 620, spread: 1, bubble: 7 },
  { id: "emily", name: "אמילי", age: 12, title: "הצלפת", color: "#db2777", ability: "ירי רחב", fireRate: 0.28, speed: 285, jump: 610, spread: 3, bubble: 7 },
  { id: "romi", name: "רומי", age: 7, title: "הקופצת", color: "#f59e0b", ability: "קפיצה כפולה", fireRate: 0.24, speed: 330, jump: 700, spread: 1, bubble: 7, doubleJump: true },
  { id: "shili", name: "שילי", age: 6, title: "המגנה", color: "#7c3aed", ability: "מגן בועה", fireRate: 0.26, speed: 275, jump: 600, spread: 1, bubble: 8, shield: true },
  { id: "liron", name: "לירון", age: 4, title: "המרפאה", color: "#059669", ability: "לבבות מרפאים", fireRate: 0.34, speed: 260, jump: 580, spread: 1, bubble: 10, healer: true },
  { id: "ori", name: "אורי", age: 3, title: "הבועות הענקיות", color: "#0891b2", ability: "בועות ענקיות", fireRate: 0.4, speed: 250, jump: 560, spread: 1, bubble: 16, noLose: true },
];

export const LEVELS = [
  {
    id: "ohad", bossName: "אוהד", bossTitle: "מלך הגיטרה החשמלית",
    place: "הסלון שהפך לבמת רוק", sky: ["#312e81", "#7c2d12"], ground: "#451a03",
    enemies: ["bear"], bossColor: "#dc2626", bossHp: 95, killsToBoss: 10,
    summon: ["bear"], music: [220, 220, 262, 330, 220, 220, 392, 330],
  },
  {
    id: "eitan", bossName: "איתן", bossTitle: "מלך האופנוע",
    place: "הכביש של כנופיית הדרדסים", sky: ["#0c4a6e", "#164e63"], ground: "#1f2937",
    enemies: ["smurf-biker", "smurf-biker", "bear"], bossColor: "#111827", bossHp: 130, killsToBoss: 12,
    summon: ["smurf-biker"], music: [196, 247, 294, 247, 196, 247, 392, 294],
  },
  {
    id: "raz", bossName: "רז", bossTitle: "הדוד המצחיק, הבוס האחרון",
    place: "מבצר הצעצועים של הדוד", sky: ["#4a044e", "#831843"], ground: "#3b0764",
    enemies: ["space-ranger", "lion"], bossColor: "#f97316", bossHp: 185, killsToBoss: 12,
    summon: ["bear", "smurf-biker"], music: [165, 165, 196, 262, 165, 165, 330, 392],
  },
];

export const DIFFICULTIES = {
  small: { label: "קטנים", enemySpeed: 0.65, enemyHp: 1, lives: 5, bossDamage: 0, bossHpScale: 0.45 },
  medium: { label: "בינוניים", enemySpeed: 1, enemyHp: 2, lives: 4, bossDamage: 1, bossHpScale: 0.75 },
  big: { label: "גדולים", enemySpeed: 1.3, enemyHp: 3, lives: 3, bossDamage: 1, bossHpScale: 1 },
};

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

export function buildLevelLayout(level) {
  const platforms = [];
  const heights = [360, 300, 390, 320, 370, 290, 380, 330];
  for (let i = 0; i < 8; i++) {
    platforms.push({ x: 520 + i * 380, y: heights[i], w: 190 });
  }
  const enemies = [];
  for (let i = 0; i < 14; i++) {
    const kind = level.enemies[i % level.enemies.length];
    const onPlatform = i % 3 === 2;
    const platform = platforms[Math.min(platforms.length - 1, Math.floor(i / 2))];
    enemies.push({
      kind,
      x: onPlatform ? platform.x + 90 : 700 + i * 205,
      y: onPlatform ? platform.y : WORLD.groundY,
      homeX: onPlatform ? platform.x + 90 : 700 + i * 205,
    });
  }
  const pickupKinds = ["star", "power", "heart", "big", "star", "rapid", "heart", "power"];
  const pickups = pickupKinds.map((kind, i) => {
    const platform = platforms[i % platforms.length];
    const onPlatform = i % 2 === 0;
    return {
      kind,
      x: onPlatform ? platform.x + 40 : 620 + i * 390,
      y: onPlatform ? platform.y - 34 : WORLD.groundY - 40,
    };
  });
  return { platforms, enemies, pickups };
}

export const PICKUPS = {
  star: { emoji: "⭐", label: "כוכב", score: 100 },
  heart: { emoji: "❤️", label: "לב", score: 0 },
  power: { emoji: "🔫", label: "ירי כפול", score: 0, seconds: 14 },
  big: { emoji: "🫧", label: "בועות ענקיות", score: 0, seconds: 14 },
  rapid: { emoji: "⚡", label: "ירי מהיר", score: 0, seconds: 14 },
};
