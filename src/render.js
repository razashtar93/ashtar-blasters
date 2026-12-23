// Rendering: everything drawn on the canvas — parallax background,
// platforms, enemies, boss, player, HUD and the win/lose screens.
// Pure read of state.game; it never mutates gameplay state.
import { HEROES, LEVELS, PICKUPS, SANSA_SPRITE, relationName } from "./config.js?v=2.0.0";
import { state, W, H, GROUND } from "./state.js?v=2.0.0";
import { save } from "./storage.js?v=2.0.0";

let ctx = null;
const sprites = {};

// Call once from main.js with the canvas 2d context. Sprite images
// start loading here; draw() falls back to emoji until they arrive.
export function initRenderer(context) {
  ctx = context;
  for (const name of ["bear", "smurf-biker", "space-ranger", "lion"]) {
    const img = new Image();
    img.src = `./assets/${name}.png`;
    sprites[name] = img;
  }
  // Cartoon family characters (v2.0.0). Heroes face right in their
  // sprite, bosses face left (toward the player), Sansa flies right.
  const chars = [...HEROES.map(h => h.sprite), ...LEVELS.map(l => l.bossSprite), SANSA_SPRITE];
  for (const path of chars) {
    const img = new Image();
    img.src = `./${path}?v=2.0.0`;
    sprites[path] = img;
  }
}
// Template figure for heroes/bosses until cartoon sprites land.
function drawTemplate(x, y, color, name, scale = 1, emoji = "🦸") {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-26, -96, 52, 96, 24); ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.beginPath(); ctx.arc(0, -112, 24, 0, Math.PI * 2); ctx.fill();
  ctx.font = "30px serif"; ctx.textAlign = "center";
  ctx.fillText(emoji, 0, -46);
  ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui";
  ctx.fillText(name, 0, 24);
  ctx.restore();
}

// Draw a character sprite with its feet at (x, y), scaled to the
// given height and flipped horizontally when needed. Returns false
// while the image is still loading so callers can fall back to the
// template figure.
function drawSprite(path, x, y, height, flip = false) {
  const img = sprites[path];
  if (!img || !img.complete || !img.naturalWidth) return false;
  const w = height * (img.naturalWidth / img.naturalHeight);
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -height, w, height);
  ctx.restore();
  return true;
}
function drawName(x, y, name) {
  ctx.fillStyle = "#fff"; ctx.font = "bold 16px system-ui"; ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 4;
  ctx.fillText(name, x, y);
  ctx.shadowBlur = 0;
}

export function draw() {
  const level = state.game ? state.game.level : state.selLevel;
  const camX = state.game ? state.game.camX : 0;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, level.sky[0]); grad.addColorStop(1, level.sky[1]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Parallax background layers
  ctx.fillStyle = "rgba(255,255,255,.14)";
  for (let i = 0; i < 10; i++) {
    const bx = ((i * 260 - camX * 0.3) % (W + 260) + W + 260) % (W + 260) - 130;
    ctx.beginPath(); ctx.arc(bx, 120 + (i % 3) * 46, 54, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,.22)";
  for (let i = 0; i < 8; i++) {
    const bx = ((i * 340 - camX * 0.6) % (W + 340) + W + 340) % (W + 340) - 170;
    ctx.fillRect(bx, 300, 150, 176);
  }
  // Themed props per level, scrolling slower than the world.
  const props = level.id === "ohad" ? ["🎸", "🔊", "🎤", "💿", "🎧"]
    : level.id === "eitan" ? ["🏠", "🚦", "🌳", "🛑", "🚗"]
    : ["🧸", "🎈", "🎲", "🪀", "🎁"];
  ctx.font = "54px serif"; ctx.textAlign = "center";
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 430 - camX * 0.45) % (W + 430) + W + 430) % (W + 430) - 120;
    ctx.globalAlpha = 0.55;
    ctx.fillText(props[i % props.length], bx, 252 + (i % 2) * 36);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = level.ground; ctx.fillRect(0, GROUND + 6, W, H - GROUND);
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "bold 20px system-ui"; ctx.textAlign = "center";
  ctx.fillText(level.place, W / 2, 34);
  if (!state.game) return;

  // Platforms
  for (const pf of state.game.platforms) {
    const px = pf.x - camX;
    if (px + pf.w < 0 || px > W) continue;
    ctx.fillStyle = "#92400e";
    ctx.beginPath(); ctx.roundRect(px, pf.y, pf.w, 18, 8); ctx.fill();
    ctx.fillStyle = "#f59e0b"; ctx.fillRect(px, pf.y, pf.w, 6);
  }
  // Boss arena marker
  const arenaX = state.game.arenaX - camX;
  if (arenaX > -40 && arenaX < W + 40 && !state.game.bossSpawned) {
    ctx.font = "40px serif"; ctx.textAlign = "center";
    ctx.fillText("⚠️", arenaX + 60, GROUND - 130);
    ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui";
    ctx.fillText(`${relationName(state.game.hero, level)} קרוב!`, arenaX + 60, GROUND - 96);
  }

  for (const pk of state.game.pickups) {
    if (pk.taken) continue;
    const px2 = pk.x - camX;
    if (px2 < -60 || px2 > W + 60) continue;
    const bob = Math.sin(state.game.t * 3 + pk.x) * 6;
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px2, pk.y + bob, 25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = "28px serif"; ctx.textAlign = "center";
    ctx.fillText(PICKUPS[pk.kind].emoji, px2, pk.y + bob + 10);
  }

  for (const e of state.game.enemies) {
    const ex = e.x - camX;
    if (ex < -90 || ex > W + 90) continue;
    if (e.kind === "toy") { ctx.save(); ctx.translate(ex, e.y); ctx.rotate(state.game.t * 4 + e.wobble); ctx.font = "40px serif"; ctx.textAlign = "center"; ctx.fillText(e.emoji || "🎮", 0, 14); ctx.restore(); continue; }
    const img = sprites[e.kind];
    const size = e.kind === "smurf-biker" ? 92 : 76;
    if (img.complete && img.naturalWidth) ctx.drawImage(img, ex - size / 2, e.y - size, size, size);
    else { ctx.font = "48px serif"; ctx.textAlign = "center"; ctx.fillText("👾", ex, e.y); }
    if (e.aggro) { ctx.font = "20px serif"; ctx.textAlign = "center"; ctx.fillText("❗", ex, e.y - size - 4); }
  }

  if (state.game.ballRain) {
    ctx.font = "42px serif"; ctx.textAlign = "center";
    for (const b of state.game.ballRain) ctx.fillText(b.emoji, b.x - camX, b.y);
  }
  if (state.game.sansa) {
    if (!drawSprite(SANSA_SPRITE, state.game.sansa.x - camX, state.game.sansa.y + 34, 84)) {
      ctx.save(); ctx.translate(state.game.sansa.x - camX, state.game.sansa.y);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-74, 20); ctx.lineTo(-18, 30); ctx.closePath(); ctx.fill();
      ctx.font = "54px serif"; ctx.textAlign = "center"; ctx.fillText("🐶", 0, 18);
      ctx.restore();
    }
    drawName(state.game.sansa.x - camX, state.game.sansa.y + 56, "סאנסה!");
  }

  if (state.game.boss && !state.game.won) {
    const bossFlip = state.game.boss.charge > 0 && state.game.boss.chargeDir > 0;
    if (state.game.level.id === "eitan") {
      ctx.save(); ctx.translate(state.game.boss.x - camX, state.game.boss.y + 16);
      if (bossFlip) ctx.scale(-1, 1);
      ctx.font = "92px serif"; ctx.textAlign = "center";
      ctx.fillText("🏍️", 0, 0);
      ctx.restore();
    }
    const bossBaseY = state.game.boss.y - (state.game.level.id === "eitan" ? 30 : 0);
    if (!drawSprite(state.game.level.bossSprite, state.game.boss.x - camX, bossBaseY, 168, bossFlip))
      drawTemplate(state.game.boss.x - camX, bossBaseY, state.game.level.bossColor, relationName(state.game.hero, state.game.level), 1.35, state.game.level.id === "eitan" ? "🪖" : "😈");
    else drawName(state.game.boss.x - camX, bossBaseY + 22, relationName(state.game.hero, state.game.level));
    ctx.fillStyle = "#000a"; ctx.fillRect(W / 2 - 220, 48, 440, 20);
    ctx.fillStyle = "#ef4444"; ctx.fillRect(W / 2 - 216, 52, 432 * Math.max(0, state.game.boss.hp / state.game.boss.maxHp), 12);
    ctx.fillStyle = "#fff"; ctx.font = "bold 17px system-ui"; ctx.textAlign = "center";
    ctx.fillText(`${relationName(state.game.hero, state.game.level)} · ${state.game.level.bossTitle}`, W / 2, 92);
  }

  if (state.game.portal) {
    const portalX = state.game.portal.x - camX;
    ctx.save(); ctx.translate(portalX, GROUND - 84);
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 84, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(34,211,238,.28)";
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = "34px serif"; ctx.textAlign = "center"; ctx.fillText("✨", 0, 12);
    ctx.fillStyle = "#fff"; ctx.font = "bold 16px system-ui";
    ctx.fillText("לשלב הבא", 0, -100);
    ctx.restore();
  }
  const px = state.game.x - camX;
  if (state.game.hurtCd <= 0 || Math.floor(state.game.t * 12) % 2 === 0) {
    // Taller heroes are older; little kids stay little.
    const heroH = Math.min(122, 64 + state.game.hero.age * 4.5) * (state.game.crouch ? 0.62 : 1);
    if (!drawSprite(state.game.hero.sprite, px, state.game.y, heroH, state.game.face < 0))
      drawTemplate(px, state.game.y, state.game.hero.color, state.game.hero.name, state.game.crouch ? 0.5 : 0.74, "🦸");
    else drawName(px, state.game.y - heroH - 8, state.game.hero.name);
  }
  if (state.game.shield) {
    ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, state.game.y - 46, 46, 0, Math.PI * 2); ctx.stroke();
  }

  for (const pr of state.game.projectiles || []) {
    ctx.font = pr.kind === "wave" ? "52px serif" : "40px serif";
    ctx.textAlign = "center";
    if (pr.warnUntil && state.game.t < pr.warnUntil) {
      ctx.fillStyle = "rgba(239,68,68,.5)";
      ctx.beginPath(); ctx.ellipse(pr.x - camX, GROUND + 2, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
    }
    ctx.fillText(pr.kind === "wave" ? "🌊" : "🎵", pr.x - camX, pr.y);
  }
  for (const b of state.game.bubbles) {
    ctx.fillStyle = "rgba(125,211,252,.45)"; ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x - camX, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  for (const p of state.game.particles) { ctx.fillStyle = p.color; ctx.fillRect(p.x - camX, p.y, 6, 6); }

  ctx.fillStyle = "#fff"; ctx.font = "bold 22px system-ui"; ctx.textAlign = "right";
  ctx.fillText(`ניקוד ${state.game.score}`, W - 16, 34);
  ctx.textAlign = "left";
  ctx.fillText("❤️".repeat(Math.max(0, state.game.lives)), 16, 34);
  const activePowers = Object.entries(state.game.powerUntil).filter(([, until]) => state.game.t < until);
  if (activePowers.length) {
    ctx.font = "bold 17px system-ui";
    ctx.fillText(activePowers.map(([k, until]) => `${PICKUPS[k].emoji} ${Math.ceil(until - state.game.t)}`).join("  "), 16, 62);
  }
  if (state.game.pickupMsg && state.game.t < state.game.pickupMsg.until) {
    ctx.textAlign = "center"; ctx.font = "bold 30px system-ui"; ctx.fillStyle = "#facc15";
    ctx.fillText(state.game.pickupMsg.text, W / 2, 130);
    ctx.fillStyle = "#fff";
  }
  if (state.devGod) {
    ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#facc15";
    ctx.fillText("🛠️ מצב מפתח: חסינות פועלת", W / 2, H - 52);
    ctx.fillStyle = "#fff";
  }
  if (!state.game.bossSpawned) {
    // Progress bar toward the boss
    const prog = Math.min(1, state.game.x / state.game.arenaX);
    ctx.fillStyle = "#000a"; ctx.fillRect(W / 2 - 180, H - 30, 360, 14);
    ctx.fillStyle = "#22c55e"; ctx.fillRect(W / 2 - 177, H - 27, 354 * prog, 8);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 15px system-ui";
    ctx.fillText(`מתקדמים אל ${relationName(state.game.hero, state.game.level)} ➡`, W / 2, H - 38);
  }

  if (state.game.over || state.game.won) {
    ctx.fillStyle = "rgba(8,6,30,.94)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.font = "bold 46px system-ui";
    ctx.fillText(state.game.won
      ? (LEVELS.indexOf(state.game.level) === LEVELS.length - 1 && state.selCampaign
        ? `🏆 ניצחתם במשחק! הילדים ניצחו את ${relationName(state.game.hero, state.game.level)}!`
        : `🎉 הילדים ניצחו את ${relationName(state.game.hero, state.game.level)}!`)
      : "אוי, נגמרו הלבבות", W / 2, 220);
    if (state.game.won) {
      const stars = state.game.lives >= 4 ? 3 : state.game.lives >= 2 ? 2 : 1;
      ctx.font = "52px system-ui";
      ctx.fillText("⭐".repeat(stars) + "☆".repeat(3 - stars), W / 2, 292);
      if (!drawSprite(state.game.hero.sprite, W / 2 - 70, 168, 118) ||
          !drawSprite(SANSA_SPRITE, W / 2 + 80, 168, 84)) {
        ctx.font = "64px system-ui";
        ctx.fillText("🐶🦸", W / 2, 150);
      }
    }
    ctx.font = "24px system-ui";
    ctx.fillText(`הניקוד: ${state.game.score}${state.game.newRecord ? "  🎉 שיא חדש!" : `  ·  השיא: ${save.best}`}`, W / 2, state.game.won ? 340 : 272);
    ctx.fillText("לחצו כדי לחזור לתפריט", W / 2, state.game.won ? 386 : 330);
    if (state.game.confetti) for (const c of state.game.confetti) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.color; ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
  }
}

