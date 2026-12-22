// Neon Strike content as data. Adding a mission/enemy/weapon is a new record
// here; the engine reads these tables and does not change.
export const VERSION = '1.0.1';

export const PLAYER = {
  maxHp: 100, speed: 7.2, sprintMul: 1.45, jumpVel: 6.4, gravity: 16,
  eye: 1.62, radius: 0.45, empCooldown: 12, empRadius: 11, empStun: 2.6,
};

export const WEAPONS = [
  { id: 'rifle', name: 'רובה פולס', icon: '🔫', damage: 16, rate: 0.115, mag: 30,
    reload: 1.25, spread: 0.014, pellets: 1, kick: 0.012, zoomFov: 58, auto: true,
    color: 0x22d3ee, sfx: 880 },
  { id: 'scatter', name: 'בלסטר פיזור', icon: '💥', damage: 11, rate: 0.78, mag: 6,
    reload: 1.7, spread: 0.055, pellets: 6, kick: 0.05, zoomFov: 62, auto: false,
    color: 0xf59e0b, sfx: 220 },
  { id: 'rail', name: 'רומח מסילה', icon: '🎯', damage: 95, rate: 1.05, mag: 5,
    reload: 1.9, spread: 0.0, pellets: 1, kick: 0.07, zoomFov: 34, auto: false,
    color: 0xe879f9, sfx: 1400 },
];

export const ENEMIES = {
  scout:   { name: 'רחפן סיור', hp: 34,  speed: 3.4, score: 100, radius: 0.55,
             hover: 2.1, fireEvery: [1.5, 2.4], boltSpeed: 17, boltDamage: 8,
             color: 0x38bdf8, eye: 0xff3860 },
  rusher:  { name: 'רץ תקיפה', hp: 46,  speed: 5.6, score: 120, radius: 0.5,
             hover: 0, melee: 12, meleeRange: 1.7, color: 0xf97316, eye: 0xff3860 },
  sentinel:{ name: 'זקיף כבד', hp: 210, speed: 1.9, score: 300, radius: 0.85,
             hover: 0, fireEvery: [2.2, 3.0], burst: 3, boltSpeed: 20,
             boltDamage: 10, color: 0xa78bfa, eye: 0xff3860 },
  turret:  { name: 'צריח', hp: 80, speed: 0, score: 180, radius: 0.6, hover: 0,
             fireEvery: [2.6, 3.4], chargeTime: 0.8, boltSpeed: 30,
             boltDamage: 16, color: 0x34d399, eye: 0xff3860 },
  titan:   { name: 'טיטאן, שומר הליבה', hp: 1500, speed: 2.4, score: 3000,
             radius: 1.7, hover: 0, boltSpeed: 22, boltDamage: 12,
             color: 0xef4444, eye: 0xfacc15 },
};

export const DIFFICULTIES = [
  { id: 'easy',   name: 'קל',    hpMul: 0.75, dmgMul: 0.6,  scoreMul: 1 },
  { id: 'normal', name: 'רגיל',  hpMul: 1,    dmgMul: 1,    scoreMul: 1.5 },
  { id: 'hard',   name: 'קשה',   hpMul: 1.35, dmgMul: 1.35, scoreMul: 2.2 },
  { id: 'legend', name: 'אגדי 🔥', hpMul: 1.8, dmgMul: 1.7, scoreMul: 3.2 },
];

// Objective types: clear (kill the spawned wave), activate (channel at a
// terminal while guards spawn), collect (pick up N cells), boss.
export const MISSIONS = [
  {
    id: 'rooftops', name: 'משימה 1: גגות השחר', short: 'גגות השחר',
    brief: 'VEX השתלט על ממסרי העיר. טהרו את הגג והפעילו את שני הממסרים.',
    sky: 0x2a1a4a, fog: [26, 95], ground: 0x2e2a4a, accent: 0xf59e0b,
    sun: 0xffb37a, sunPos: [-30, 26, -40], arena: [46, 34], music: 112,
    objectives: [
      { type: 'clear', text: 'טהרו את הגג מרחפני הסיור',
        spawns: [['scout', 4], ['rusher', 2]] },
      { type: 'activate', text: 'הפעילו את ממסר א׳ (עמדו לידו)', at: [-16, -11],
        channel: 3.2, guards: [['scout', 3], ['rusher', 2]] },
      { type: 'activate', text: 'הפעילו את ממסר ב׳', at: [16, -11],
        channel: 3.2, guards: [['scout', 3], ['sentinel', 1]] },
      { type: 'clear', text: 'החזיקו את הגג עד לפינוי',
        spawns: [['rusher', 4], ['scout', 3], ['sentinel', 1]] },
    ],
  },
  {
    id: 'metro', name: 'משימה 2: מעמקי המטרו', short: 'מעמקי המטרו',
    brief: 'תאי האנרגיה של העיר נגנבו למנהרות. החזירו אותם ופתחו את השער.',
    sky: 0x04141c, fog: [14, 62], ground: 0x12303a, accent: 0x2dd4bf,
    sun: 0x7dd3fc, sunPos: [10, 30, 10], arena: [52, 26], music: 124,
    objectives: [
      { type: 'collect', text: 'אספו 4 תאי אנרגיה', count: 4,
        cells: [[-20, -8], [-7, 8], [8, -8], [20, 8]],
        spawns: [['rusher', 3], ['scout', 2]] },
      { type: 'activate', text: 'פתחו את שער האבטחה', at: [22, 0],
        channel: 3.6, guards: [['turret', 2], ['rusher', 3]] },
      { type: 'clear', text: 'השמידו את קני הצריחים',
        spawns: [['turret', 3], ['sentinel', 1], ['scout', 3]] },
    ],
  },
  {
    id: 'skyport', name: 'משימה 3: נמל השמיים', short: 'נמל השמיים',
    brief: 'הליבה כאן. הורידו את המגן והשמידו את הטיטאן ששומר עליה.',
    sky: 0x3b1030, fog: [30, 110], ground: 0x3a2438, accent: 0xe879f9,
    sun: 0xff8a5c, sunPos: [34, 18, -30], arena: [50, 38], music: 132,
    objectives: [
      { type: 'clear', text: 'טהרו את מסלול הנחיתה',
        spawns: [['scout', 4], ['sentinel', 1], ['rusher', 3]] },
      { type: 'activate', text: 'הורידו את מגן הליבה', at: [0, -14],
        channel: 4, guards: [['turret', 2], ['scout', 3]] },
      { type: 'boss', text: 'השמידו את הטיטאן', enemy: 'titan' },
    ],
  },
];

// Touch layout grid (px). Buttons are placed on this grid with gaps so they
// can never overlap; a test asserts pairwise separation. Offsets are from
// the safe-area edge, added in CSS via env(safe-area-inset-*).
export const TOUCH_LAYOUT = {
  fire:    { right: 18,  bottom: 84,  size: 88 },
  jump:    { right: 30,  bottom: 188, size: 60 },
  reload:  { right: 122, bottom: 92,  size: 56 },
  weapon:  { right: 122, bottom: 164, size: 56 },
  emp:     { right: 30,  bottom: 264, size: 56 },
  stick:   { left: 18,   bottom: 84,  size: 124 },
};
