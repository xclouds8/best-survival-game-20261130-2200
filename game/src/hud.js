// hud.js — every readout the survivor sees: health and hunger bars, the day
// counter and time-of-day dial, inventory slots, the craft menu, and the
// title / end screens. Drawn on the same canvas, in the same art as the
// world. One job: make the state of the run readable at a glance.
import { PALETTES, hudScale, RECIPES, RECIPE_KEYS, DAY_LENGTH, DAYLIGHT_END } from './config.js';
import { inventorySlots } from './player.js';
import { craftMenuLines } from './crafting.js';

// Score: driftwood gathered is worth 10, each wraith banished 50, each night
// survived 150. Shown top-right so the run's progress always reads.
export function scoreOf(game) {
  const s = game.stats || { wood: 0, banished: 0 };
  return s.wood * 10 + s.banished * 50 + (game.world.day - 1) * 150;
}

function bar(ctx, x, y, w, h, frac, fill, label, icon) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2c2c30';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, Math.max(0, frac))), h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(h * 0.72)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon ? `${icon} ${label}` : label, x + 8, y + h / 2 + 1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTopBar(ctx, game) {
  const { player, world, variant } = game;
  const pal = PALETTES[variant];
  const s = hudScale(variant);
  const pad = 12;
  const barW = Math.round(230 * s);
  const barH = Math.round(20 * s);
  const panelW = barW * 2 + 170 * s + pad * 4;
  const panelH = barH * 2 + pad * 3 + 8;
  ctx.fillStyle = pal.hudBg;
  roundRect(ctx, pad, pad, panelW, panelH, 10);
  ctx.fill();
  ctx.strokeStyle = pal.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  bar(ctx, pad + 10, pad + 10, barW, barH, player.health / 100, pal.barHealth, `HP ${Math.round(player.health)}`, '♥');
  bar(ctx, pad + 10, pad + 10 + barH + 8, barW, barH, player.hunger / 100, pal.barHunger, `HUNGER ${Math.round(player.hunger)}`, '');
  // Day counter + time-of-day dial.
  const cx = pad + 10 + barW + 62;
  const cy = pad + 10 + barH + 4;
  const r = 30 * s;
  ctx.fillStyle = '#101418';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const frac = world.time / DAY_LENGTH;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  // Day arc (gold) and night arc (deep blue).
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, -Math.PI / 2, -Math.PI / 2 + (DAYLIGHT_END / DAY_LENGTH) * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#3a5a8a';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, -Math.PI / 2 + (DAYLIGHT_END / DAY_LENGTH) * Math.PI * 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * (r - 4), cy + Math.sin(ang) * (r - 4), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.hudText;
  ctx.font = `bold ${Math.round(17 * s)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`DAY ${world.day}`, cx + r + 12, cy - 11);
  ctx.fillText(world.time < DAYLIGHT_END ? '☀ DAY' : '☾ NIGHT', cx + r + 12, cy + 11);
  // Weather, resource counts and score, right of the panel. The full
  // strings are drawn whenever they fit (variant A fits, so its shots are
  // pixel-identical to v1). If they would run off the right edge — variant
  // B at 1.25x scale — switch to compact strings and shrink the font until
  // the widest line fits, so clock + SCORE are always fully visible.
  const clock = world.time < DAYLIGHT_END
    ? `DAY ${world.day} — ${Math.ceil(DAYLIGHT_END - world.time)}s of light`
    : `NIGHT ${world.day} — ${Math.ceil(DAY_LENGTH - world.time)}s till dawn`;
  const weather = world.weather === 'rain' ? 'Rain' : world.weather === 'ash' ? 'Drifting ash' : '☀ Clear';
  const rx = pad + panelW + 16;
  const avail = 1280 - rx - 16;
  let line1 = `Weather: ${weather}      ${clock}`;
  let line2 = `Wood ${player.wood}   ·   Shards ${player.stone}   ·   Glowcaps ${player.food}      SCORE ${scoreOf(game)}`;
  let fs = Math.round(15 * s);
  ctx.font = `bold ${fs}px system-ui, sans-serif`;
  if (Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) > avail) {
    const shortClock = world.time < DAYLIGHT_END
      ? `DAY ${world.day} — ${Math.ceil(DAYLIGHT_END - world.time)}s light`
      : `NIGHT ${world.day} — ${Math.ceil(DAY_LENGTH - world.time)}s to dawn`;
    line1 = `${weather}  ·  ${shortClock}`;
    line2 = `Wood ${player.wood} · Shards ${player.stone} · Glowcaps ${player.food} · SCORE ${scoreOf(game)}`;
    const widest = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width);
    if (widest > avail) {
      fs = Math.max(11, Math.floor((fs * avail) / widest));
      ctx.font = `bold ${fs}px system-ui, sans-serif`;
    }
  }
  ctx.fillStyle = pal.hudText;
  ctx.textAlign = 'left';
  ctx.fillText(line1, rx, pad + 22);
  ctx.fillStyle = '#ffe9a3';
  ctx.fillText(line2, rx, pad + 46);
}

export function drawInventory(ctx, game) {
  const { player, variant } = game;
  const pal = PALETTES[variant];
  const s = hudScale(variant);
  const slots = inventorySlots(player);
  const slot = Math.round(56 * s);
  const gap = 8;
  const totalW = slots.length * slot + (slots.length - 1) * gap;
  const x0 = Math.round((1280 - totalW) / 2);
  const y0 = 720 - slot - 28; // leaves room for the slot labels underneath
  ctx.font = `bold ${Math.round(14 * s)}px system-ui, sans-serif`;
  ctx.fillStyle = pal.hudText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('HOTBAR  [E eat glowcap · C craft · 1-5 build · F feed fire]', 640, y0 - 8);
  slots.forEach((sl, i) => {
    const x = x0 + i * (slot + gap);
    const y = y0;
    ctx.fillStyle = pal.hudBg;
    roundRect(ctx, x, y, slot, slot, 8);
    ctx.fill();
    ctx.strokeStyle = sl.count > 0 ? pal.hudEdge : 'rgba(216,198,144,0.35)';
    ctx.lineWidth = i === 0 && sl.count > 0 ? 3 : 2;
    ctx.stroke();
    drawIcon(ctx, sl.icon, x + slot / 2, y + slot / 2 - 6, slot * 0.32);
    ctx.fillStyle = pal.hudText;
    ctx.font = `bold ${Math.round(15 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(sl.count > 0 ? String(sl.count) : '—', x + slot / 2, y + slot - 8);
    ctx.font = `${Math.round(11 * s)}px system-ui, sans-serif`;
    ctx.fillStyle = '#cfc4a0';
    ctx.fillText(sl.label, x + slot / 2, y + slot + 14);
  });
  if (player.hasTorch) {
    ctx.textAlign = 'left';
    ctx.font = `bold ${Math.round(14 * s)}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Torch lit', x0 + totalW + 14, y0 + slot / 2 + 5);
  }
}

// Objective line on a dark pill, bottom-left: the run's goal always reads.
export function drawObjective(ctx, game) {
  const { player, world, variant } = game;
  const pal = PALETTES[variant];
  let text;
  if (player.pyreLit) text = 'The pyre burns — rescue is coming!';
  else if (world.fires.length === 0) text = 'Gather driftwood + shards — build a campfire!';
  else if (world.palisades.length === 0) text = 'Fire up! Build a palisade, then save wood for the pyre.';
  else {
    const need = Math.max(0, 12 - player.wood);
    text = need > 0 ? `Light the signal pyre to win — ${need} more driftwood.` : 'You have the wood! Press C, then 3.';
  }
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  const x = 12;
  const y = 720 - 56 - 28; // level with the hotbar, in the free bottom-left
  ctx.fillStyle = pal.hudBg;
  roundRect(ctx, x, y, w, 30, 8);
  ctx.fill();
  ctx.strokeStyle = pal.hudEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 14, y + 16);
}

export function drawIcon(ctx, icon, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  if (icon === 'log') {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-r, -r * 0.55, r * 2, r * 1.1);
    ctx.fillStyle = '#d8a05a';
    ctx.beginPath();
    ctx.arc(r, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'rock') {
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.5);
    ctx.lineTo(-r * 0.4, -r);
    ctx.lineTo(r * 0.7, -r * 0.6);
    ctx.lineTo(r, r * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'glowcap') {
    ctx.fillStyle = '#c0392b';
    for (const [ox, oy] of [[-r * 0.4, 0], [r * 0.4, -r * 0.2], [0, r * 0.45]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(-r * 0.2, -r - 2, r * 0.4, r * 0.5);
  } else if (icon === 'axe') {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, r * 0.8);
    ctx.lineTo(r * 0.5, -r * 0.6);
    ctx.stroke();
    ctx.fillStyle = '#b8bcc4';
    ctx.beginPath();
    ctx.arc(r * 0.55, -r * 0.6, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'torch') {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-r * 0.18, -r * 0.2, r * 0.36, r * 1.1);
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.arc(0, -r * 0.5, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(0, -r * 0.5, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCraftMenu(ctx, game) {
  const { player, variant } = game;
  const pal = PALETTES[variant];
  const s = hudScale(variant);
  const lines = craftMenuLines(player);
  const w = Math.round(470 * s);
  const rowH = Math.round(56 * s);
  const h = 44 + lines.length * rowH + 12;
  const x = 1280 - w - 12;
  const y = 100;
  ctx.fillStyle = pal.hudBg;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = pal.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = pal.hudText;
  ctx.font = `bold ${Math.round(18 * s)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('CRAFT  (keys 1-5, C to close)', x + 14, y + 28);
  lines.forEach((line, i) => {
    const ry = y + 44 + i * rowH;
    ctx.fillStyle = line.affordable ? '#3d5a34' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x + 10, ry, w - 20, rowH - 8, 8);
    ctx.fill();
    ctx.fillStyle = line.affordable ? '#ffffff' : '#9a9a8a';
    ctx.font = `bold ${Math.round(16 * s)}px system-ui, sans-serif`;
    ctx.fillText(`${line.num}. ${line.name}`, x + 20, ry + 22);
    ctx.font = `${Math.round(12 * s)}px system-ui, sans-serif`;
    ctx.fillStyle = line.affordable ? '#ffe9a3' : '#8a8a7a';
    ctx.fillText(`${line.cost}  —  ${line.desc}`, x + 20, ry + 42);
    if (!line.affordable) {
      ctx.fillStyle = '#ff6b5e';
      ctx.font = `bold ${Math.round(13 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(line.owned ? 'OWNED' : 'NEED MORE', x + w - 20, ry + 22);
      ctx.textAlign = 'left';
    }
  });
}

export function drawMessage(ctx, game) {
  const { message, messageTimer } = game;
  if (!message || messageTimer <= 0) return;
  const alpha = Math.min(1, messageTimer);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(message).width + 36;
  ctx.fillStyle = 'rgba(20,26,18,0.85)';
  roundRect(ctx, 640 - w / 2, 84, w, 38, 10);
  ctx.fill();
  ctx.strokeStyle = '#d8c690';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.fillText(message, 640, 109);
  ctx.restore();
}

export function drawPopups(ctx, popups, camera) {
  ctx.save();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const p of popups) {
    ctx.globalAlpha = Math.min(1, p.life / 0.4);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x - camera.x, p.y - camera.y);
  }
  ctx.restore();
}

export function drawTitle(ctx, game) {
  const { variant } = game;
  const pal = PALETTES[variant];
  ctx.fillStyle = 'rgba(6, 12, 8, 0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 88px Georgia, serif';
  ctx.fillText('CINDER ISLE', 640, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Fire is life — and bait.', 640, 300);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = pal.hudText;
  ctx.fillText('WASD / arrows — move      Click — chop · crack · pick · fight', 640, 360);
  ctx.fillText('E — eat a glowcap      C — craft      1-5 — build      F — feed the fire', 640, 392);
  ctx.fillStyle = '#ffe9a3';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('▶  Press ENTER or click to begin  —  survive 3 nights, light the pyre', 640, 470);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#cfc4a0';
  ctx.fillText('Ashwraiths hunt after dark, drawn to your firelight. Burn wood to live — or save it to win.', 640, 520);
}

export function drawEnd(ctx, game) {
  const { player, world } = game;
  ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('THE EMBER DIES', 640, 280);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`You survived ${world.day - 1} night${world.day - 1 === 1 ? '' : 's'} — Day ${world.day} was your last.`, 640, 340);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a3';
  const s = game.stats || { wood: 0, banished: 0 };
  ctx.fillText(`SCORE ${scoreOf(game)}   ·   Driftwood gathered: ${s.wood}   ·   Wraiths banished: ${s.banished}   ·   Campfires: ${world.fires.length}`, 640, 392);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R to try again', 640, 460);
}

export function drawWin(ctx, game) {
  const { player, world } = game;
  ctx.fillStyle = 'rgba(8, 16, 10, 0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  // The rescue ship on the horizon, top-right, sails lit by the dawn.
  drawRescueShip(ctx, 1030, 150);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('DAWN BREAKS — RESCUED', 640, 280);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('The signal pyre burned bright. The rescue ship saw it.', 640, 340);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a3';
  const s = game.stats || { wood: 0, banished: 0 };
  ctx.fillText(`SCORE ${scoreOf(game)}   ·   Nights survived: ${world.day - 1}   ·   Driftwood gathered: ${s.wood}   ·   Wraiths banished: ${s.banished}`, 640, 392);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R to play again', 640, 460);
}

// The rescue ship that answers the signal pyre: timber hull, two masts
// with dawn-lit sails, a red pennant, riding gold-tipped waves.
function drawRescueShip(ctx, cx, cy) {
  const g = ctx.createRadialGradient(cx, cy - 20, 10, cx, cy - 20, 130);
  g.addColorStop(0, 'rgba(255, 190, 80, 0.5)');
  g.addColorStop(1, 'rgba(255, 190, 80, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy - 20, 130, 0, Math.PI * 2);
  ctx.fill();
  // Hull: dark timber with a gold waterline.
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(cx - 95, cy + 18);
  ctx.lineTo(cx + 95, cy + 18);
  ctx.lineTo(cx + 78, cy + 48);
  ctx.lineTo(cx - 78, cy + 48);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 95, cy + 18);
  ctx.lineTo(cx + 95, cy + 18);
  ctx.stroke();
  // Masts.
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy + 18);
  ctx.lineTo(cx - 42, cy - 78);
  ctx.moveTo(cx + 38, cy + 18);
  ctx.lineTo(cx + 38, cy - 62);
  ctx.stroke();
  // Cream sails, catching the dawn light.
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy - 74);
  ctx.quadraticCurveTo(cx - 78, cy - 40, cx - 42, cy - 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 38, cy - 58);
  ctx.quadraticCurveTo(cx + 76, cy - 30, cx + 38, cy - 2);
  ctx.closePath();
  ctx.fill();
  // Red pennant on the main mast.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(cx + 38, cy - 62);
  ctx.lineTo(cx + 62, cy - 56);
  ctx.lineTo(cx + 38, cy - 50);
  ctx.closePath();
  ctx.fill();
  // Gold-tipped waves under the hull.
  ctx.strokeStyle = 'rgba(255, 233, 163, 0.8)';
  ctx.lineWidth = 3;
  for (const [ox, oy] of [[-70, 58], [0, 62], [70, 58]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox - 26, cy + oy);
    ctx.quadraticCurveTo(cx + ox, cy + oy - 8, cx + ox + 26, cy + oy);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a3';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE RESCUE SHIP', cx, cy + 86);
}
