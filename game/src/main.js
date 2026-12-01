// main.js — Cinder Isle: the game loop, input, camera and world rendering.
// It wires the modules together: world owns the isle, player owns the Keeper,
// gather/crafting own resources, wraiths own the Ashwraiths, hud owns the
// readouts, audio owns the sound. Nothing here draws a sprite by hand twice.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, PALETTES, variantFromQuery, DAYLIGHT_END, FIRE_SAFE_RADIUS, PALISADE_RADIUS, FIRE_FEED_WOOD, FIRE_FEED_FUEL, FIRE_FUEL_MAX, RECIPE_KEYS } from './config.js';
import { createWorld, updateWorld, isNight, daylight, nearestFire, nearestPalisade, KIND_DRIFT, KIND_SHARD, KIND_GLOWCAP } from './world.js';
import { createPlayer, movePlayer, drainNeeds, eatGlowcap, hurtPlayer } from './player.js';
import { gatherAt, createPopups, addPopup, updatePopups } from './gather.js';
import { craft } from './crafting.js';
import { createWraiths, updateWraiths, attackWraith } from './wraiths.js';
import { createAudio, startAudio, soundChop, soundPickup, soundCraft, soundHurt, soundGrowl, soundEat, updateMusic } from './audio.js';
import { drawTopBar, drawInventory, drawCraftMenu, drawMessage, drawPopups, drawObjective, drawTitle, drawEnd, drawWin } from './hud.js';
import { stageShot } from './shots.js';
import { clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const variant = variantFromQuery(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '20261130', 10) || 20261130;

function newStats() {
  return { wood: 0, banished: 0 };
}

let game;
if (shotName) {
  game = stageShot(shotName, variant);
  game.popups = createPopups();
  game.audio = createAudio();
  game.camera = { x: 0, y: 0 };
  game.keys = {};
  game.time = 0;
  if (!game.stats) game.stats = newStats();
  game.frozen = true; // staged shot: hold the frame exactly as staged
} else {
  game = {
    world: createWorld(seed),
    player: createPlayer(),
    wraiths: createWraiths(),
    variant,
    screen: 'title',
    craftOpen: false,
    message: '',
    messageTimer: 0,
    popups: createPopups(),
    audio: createAudio(),
    camera: { x: 0, y: 0 },
    keys: {},
    time: 0,
    stats: newStats(),
    wasNight: false,
  };
}

function resize() {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
}
resize();

const keys = {
  up: false, down: false, left: false, right: false,
};
game.keys = keys;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.key] || KEYMAP[e.code]) {
    keys[KEYMAP[e.key] || KEYMAP[e.code]] = true;
    e.preventDefault();
  }
  if (e.code === 'Enter' && game.screen === 'title') {
    game.screen = 'play';
    startAudio(game.audio);
    setMessage('Gather driftwood + ember-shards — build a campfire before nightfall!');
  }
  if (e.code === 'KeyE' && game.screen === 'play') {
    if (eatGlowcap(game.player)) {
      soundEat(game.audio);
      setMessage('Ate a glowcap. Hunger restored.');
    }
  }
  if (e.code === 'KeyF' && game.screen === 'play') feedFire();
  if (e.code === 'KeyC' && game.screen === 'play') game.craftOpen = !game.craftOpen;
  if (e.code === 'KeyR' && (game.screen === 'over' || game.screen === 'win' || game.screen === 'play')) restart();
  if (game.screen === 'play' && game.craftOpen) {
    const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
    if (idx >= 0) tryCraft(RECIPE_KEYS[idx]);
  }
  if (e.code === 'KeyM') game.audio.muted = !game.audio.muted;
});

window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.key] || KEYMAP[e.code]) keys[KEYMAP[e.key] || KEYMAP[e.code]] = false;
});

// Feed the nearest lit campfire: 2 driftwood for 30 fuel. The trade-off,
// on one key: burn wood to live tonight, or save it for the signal pyre.
function feedFire() {
  const fire = nearestFire(game.world, game.player.x, game.player.y);
  if (!fire || fire.dist > 220) {
    setMessage('No campfire nearby — build one first (C, then 1).');
    return;
  }
  if (game.player.wood < FIRE_FEED_WOOD) {
    setMessage('Not enough driftwood to feed the fire!');
    return;
  }
  game.player.wood -= FIRE_FEED_WOOD;
  fire.fire.fuel = Math.min(FIRE_FUEL_MAX, fire.fire.fuel + FIRE_FEED_FUEL);
  soundCraft(game.audio);
  setMessage(`Fed the fire (+${FIRE_FEED_FUEL} fuel). It burns brighter.`);
}

canvas.addEventListener('mousedown', (e) => {
  startAudio(game.audio);
  if (game.screen === 'title') {
    game.screen = 'play';
    setMessage('Gather driftwood + ember-shards — build a campfire before nightfall!');
    return;
  }
  if (game.screen !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const sy = (e.clientY - rect.top) * (VIEW_H / rect.height);
  const wx = sx + game.camera.x;
  const wy = sy + game.camera.y;
  // Wraiths first: a click on a wraith is a fight, not a harvest.
  const attack = attackWraith(game.wraiths, game.player, wx, wy);
  if (attack) {
    soundChop(game.audio);
    if (attack.type === 'kill') {
      game.stats.banished += 1;
      game.player.food += 1;
      addPopup(game.popups, attack.kind === 'elder' ? 'Elder wraith banished! +1 glowcap' : 'Ashwraith banished! +1 glowcap', attack.x, attack.y - 20, '#ffd23e');
    } else {
      addPopup(game.popups, 'Hit!', attack.x, attack.y - 20, '#ffffff');
    }
    return;
  }
  const ev = gatherAt(game.world, game.player, wx, wy);
  if (!ev) return;
  if (ev.type === 'fell' && ev.kind === KIND_DRIFT) {
    soundChop(game.audio);
    game.stats.wood += ev.gain;
    addPopup(game.popups, `+${ev.gain} Driftwood`, ev.x, ev.y - 30, '#ffe9a3');
  } else if (ev.type === 'fell' && ev.kind === KIND_SHARD) {
    soundChop(game.audio);
    addPopup(game.popups, `+${ev.gain} Ember-shards`, ev.x, ev.y - 30, '#d8a0ff');
  } else if (ev.type === 'pick') {
    soundPickup(game.audio);
    addPopup(game.popups, `+${ev.gain} Glowcaps`, ev.x, ev.y - 30, '#7dffd4');
  } else {
    soundChop(game.audio);
  }
});

function tryCraft(key) {
  const owned = (key === 'axe' && game.player.hasAxe) || (key === 'torch' && game.player.hasTorch) || (key === 'pyre' && game.player.pyreLit);
  if (owned) {
    setMessage('Already crafted!');
    return;
  }
  const result = craft(game.world, game.player, key);
  if (!result) {
    setMessage('Not enough resources — gather more first!');
    return;
  }
  soundCraft(game.audio);
  setMessage(result.text);
  addPopup(game.popups, result.text, game.player.x, game.player.y - 44, '#ffd23e');
  if (result.kind === 'pyre') game.screen = 'win';
}

function setMessage(text) {
  game.message = text;
  game.messageTimer = 3.5;
}

function restart() {
  const fresh = {
    world: createWorld(seed + Math.floor(Math.random() * 1000)),
    player: createPlayer(),
    wraiths: createWraiths(),
    variant,
    screen: 'play',
    craftOpen: false,
    message: 'A new dawn. Survive.',
    messageTimer: 3,
    popups: createPopups(),
    audio: game.audio,
    camera: { x: 0, y: 0 },
    keys,
    time: 0,
    stats: newStats(),
    wasNight: false,
  };
  Object.assign(game, fresh);
}

let lightCanvasCache = null;
function getLightCanvas() {
  if (!lightCanvasCache) {
    lightCanvasCache = document.createElement('canvas');
    lightCanvasCache.width = VIEW_W;
    lightCanvasCache.height = VIEW_H;
  }
  return lightCanvasCache;
}

// ---- rendering: the world, drawn by hand on the canvas ----

function drawWorld() {
  const { world, player, variant } = game;
  const pal = PALETTES[variant];
  const cam = game.camera;
  const light = daylight(world);
  // Ground: mottled volcanic grass via a deterministic checker of two greens.
  ctx.fillStyle = pal.grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cell = 96;
  const x0 = Math.floor(cam.x / cell) * cell;
  const y0 = Math.floor(cam.y / cell) * cell;
  for (let gx = x0; gx < cam.x + VIEW_W + cell; gx += cell) {
    for (let gy = y0; gy < cam.y + VIEW_H + cell; gy += cell) {
      const hash = ((gx * 31 + gy * 17) % 5 + 5) % 5;
      if (hash === 0) {
        ctx.fillStyle = pal.grassDark;
        ctx.fillRect(gx - cam.x, gy - cam.y, cell, cell);
      } else if (hash === 4) {
        ctx.fillStyle = pal.grassLight;
        ctx.fillRect(gx - cam.x, gy - cam.y, cell, cell);
      }
    }
  }
  // Black-sand clearing at spawn.
  ctx.fillStyle = pal.dirt;
  ctx.beginPath();
  ctx.ellipse(WORLD_W / 2 - cam.x, WORLD_H / 2 - cam.y, 220, 160, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tide pools.
  for (const p of world.ponds) {
    ctx.fillStyle = pal.water;
    ctx.beginPath();
    ctx.ellipse(p.x - cam.x, p.y - cam.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Palisade rings (drawn under nodes so the stakes read).
  for (const p of world.palisades) drawPalisade(p.x - cam.x, p.y - cam.y, pal);
  // Resource nodes, sorted by y so nearer ones overlap farther ones.
  const nodes = [...world.nodes].filter((n) => n.hp > 0 || (n.kind === KIND_GLOWCAP && n.caps > 0));
  nodes.sort((a, b) => a.y - b.y);
  for (const n of nodes) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    if (n.kind === KIND_DRIFT) drawDriftwood(sx, sy, n, pal);
    else if (n.kind === KIND_SHARD) drawShard(sx, sy, n, pal);
    else drawGlowcap(sx, sy, n, pal);
  }
  // Signal pyres, then campfires.
  for (const p of world.pyres) drawPyre(p.x - cam.x, p.y - cam.y, game.time, pal);
  for (const f of world.fires) drawCampfire(f.x - cam.x, f.y - cam.y, game.time, pal, f);
  // Ashwraiths.
  for (const w of game.wraiths.list) drawWraith(w.x - cam.x, w.y - cam.y, w, pal);
  // The Keeper.
  drawPlayer(player.x - cam.x, player.y - cam.y, player, pal);
  // Night darkness + firelight, on an offscreen layer so the light holes
  // cut the darkness only — never the ground drawn underneath.
  const dark = 1 - light;
  if (dark > 0.03) {
    const lightCanvas = getLightCanvas();
    const lctx = lightCanvas.getContext('2d');
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.fillStyle = `rgba(5, 10, 30, ${(dark * 0.72).toFixed(3)})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    // v3 legibility: the firelight hole is 1.3x the safe radius, so the
    // palisade ring + camp read at a glance when the sheet is shrunk; the
    // darkness itself is untouched (same alpha), night mood kept.
    const LIGHT_R = Math.round(FIRE_SAFE_RADIUS * 1.3);
    for (const f of world.fires) {
      if (!f.lit) continue;
      const g = lctx.createRadialGradient(f.x - cam.x, f.y - cam.y, 20, f.x - cam.x, f.y - cam.y, LIGHT_R);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(f.x - cam.x, f.y - cam.y, LIGHT_R, 0, Math.PI * 2);
      lctx.fill();
    }
    for (const p of world.pyres) {
      if (!p.lit) continue;
      const g = lctx.createRadialGradient(p.x - cam.x, p.y - cam.y, 30, p.x - cam.x, p.y - cam.y, 260);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(p.x - cam.x, p.y - cam.y, 260, 0, Math.PI * 2);
      lctx.fill();
    }
    if (player.hasTorch) {
      const g = lctx.createRadialGradient(player.x - cam.x, player.y - cam.y, 10, player.x - cam.x, player.y - cam.y, 130);
      g.addColorStop(0, 'rgba(0,0,0,0.9)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(player.x - cam.x, player.y - cam.y, 130, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm tint over the lit ground (v3: same 1.3x wider pool as the hole).
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of world.fires) {
      if (!f.lit) continue;
      const g = ctx.createRadialGradient(f.x - cam.x, f.y - cam.y, 10, f.x - cam.x, f.y - cam.y, 195);
      g.addColorStop(0, 'rgba(255, 150, 40, 0.28)');
      g.addColorStop(1, 'rgba(255, 150, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x - cam.x, f.y - cam.y, 195, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Rain streaks / drifting ash.
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.45)';
    ctx.lineWidth = 2;
    for (const d of world.rainDrops) {
      const x = d.x * VIEW_W;
      const y = d.y * VIEW_H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
      ctx.stroke();
    }
  } else if (world.weather === 'ash') {
    for (const m of world.ashMotes) {
      ctx.fillStyle = 'rgba(220, 200, 180, 0.5)';
      ctx.beginPath();
      ctx.arc(m.x * VIEW_W, m.y * VIEW_H, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // World border: a ring of dark basalt marking the edge of the isle.
  ctx.strokeStyle = 'rgba(15, 15, 20, 0.9)';
  ctx.lineWidth = 10;
  ctx.strokeRect(-cam.x - 5, -cam.y - 5, WORLD_W + 10, WORLD_H + 10);
}

// Driftwood: a beached log with ember cracks, cream-outlined to read.
function drawDriftwood(x, y, n, pal) {
  const s = n.size;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12 * s);
  ctx.fillStyle = '#7a5a38';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-34 * s, -10 * s, 68 * s, 20 * s, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5d4023';
  ctx.beginPath();
  ctx.roundRect(-34 * s, -10 * s, 68 * s, 7 * s, 6);
  ctx.fill();
  // Ember cracks glowing in the log.
  ctx.strokeStyle = '#ff7a00';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18 * s, -4 * s);
  ctx.lineTo(-8 * s, 2 * s);
  ctx.lineTo(4 * s, -3 * s);
  ctx.lineTo(16 * s, 3 * s);
  ctx.stroke();
  ctx.restore();
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(n.maxHp - n.hp), x, y - 18 * s);
  }
}

// Ember-shard: a cluster of glowing violet crystals.
function drawShard(x, y, n, pal) {
  const s = n.size;
  const pulse = 0.7 + Math.sin(game.time * 2 + n.sway) * 0.3;
  ctx.save();
  ctx.globalAlpha = 0.35 * pulse;
  ctx.fillStyle = '#a06bff';
  ctx.beginPath();
  ctx.arc(x, y - 12, 30 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#7a3fd4';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2;
  for (const [ox, oy, w, h] of [[-14, 0, 12, 30], [0, -6, 14, 38], [14, 0, 11, 26]]) {
    ctx.beginPath();
    ctx.moveTo(x + ox * s - w / 2, y);
    ctx.lineTo(x + ox * s, y - h * s);
    ctx.lineTo(x + ox * s + w / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(x, y - 26 * s, 4, 0, Math.PI * 2);
  ctx.fill();
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(n.maxHp - n.hp), x, y - 46 * s);
  }
}

// Glowcap: a cluster of mushrooms with glowing teal caps.
function drawGlowcap(x, y, n, pal) {
  const pulse = 0.75 + Math.sin(game.time * 2.4 + n.sway) * 0.25;
  ctx.save();
  ctx.globalAlpha = 0.3 * pulse;
  ctx.fillStyle = '#2affd4';
  ctx.beginPath();
  ctx.arc(x, y - 10, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const spots = [[-14, 0, 1], [0, -6, 1.25], [14, -2, 0.9]];
  for (let i = 0; i < n.caps; i += 1) {
    const [ox, oy, sc] = spots[i];
    ctx.fillStyle = '#f4ecd8';
    ctx.fillRect(x + ox - 3 * sc, y + oy - 6 * sc, 6 * sc, 12 * sc);
    ctx.fillStyle = '#19c8a6';
    ctx.beginPath();
    ctx.arc(x + ox, y + oy - 6 * sc, 10 * sc, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ox - 3 * sc, y + oy - 9 * sc, 2, 0, Math.PI * 2);
    ctx.arc(x + ox + 3 * sc, y + oy - 10 * sc, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Palisade: a ring of sharpened stakes around a camp, with a gate gap.
function drawPalisade(x, y, pal) {
  ctx.strokeStyle = 'rgba(244, 236, 216, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, PALISADE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#6b4423';
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    if (i === 0) continue; // the gate gap, facing south
    const px = x + Math.cos(a) * PALISADE_RADIUS;
    const py = y + Math.sin(a) * PALISADE_RADIUS;
    ctx.beginPath();
    ctx.moveTo(px - 5, py + 10);
    ctx.lineTo(px, py - 16);
    ctx.lineTo(px + 5, py + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a3';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PALISADE — SAFE', x, y - PALISADE_RADIUS - 8);
}

function drawCampfire(x, y, t, pal, fire) {
  // Stone ring.
  ctx.fillStyle = pal.rock;
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 24, y + Math.sin(a) * 12, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 2);
  ctx.lineTo(x + 16, y - 4);
  ctx.moveTo(x + 16, y + 2);
  ctx.lineTo(x - 16, y - 4);
  ctx.stroke();
  if (fire && fire.lit) {
    // Flickering flame.
    const flick = 1 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08;
    ctx.fillStyle = pal.fire;
    ctx.beginPath();
    ctx.moveTo(x - 12 * flick, y);
    ctx.quadraticCurveTo(x - 8 * flick, y - 30 * flick, x, y - 38 * flick);
    ctx.quadraticCurveTo(x + 8 * flick, y - 30 * flick, x + 12 * flick, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.fireCore;
    ctx.beginPath();
    ctx.moveTo(x - 6 * flick, y);
    ctx.quadraticCurveTo(x - 4, y - 18 * flick, x, y - 24 * flick);
    ctx.quadraticCurveTo(x + 4, y - 18 * flick, x + 6 * flick, y);
    ctx.closePath();
    ctx.fill();
    // Fuel bar above the fire, so the trade-off always reads.
    const bw = 56;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - bw / 2, y - 58, bw, 8);
    ctx.fillStyle = fire.fuel > 30 ? '#ff9a2a' : '#ff3b30';
    ctx.fillRect(x - bw / 2 + 1, y - 57, (bw - 2) * (fire.fuel / FIRE_FUEL_MAX), 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`FIRE ${Math.round(fire.fuel)}`, x, y - 64);
  } else {
    // Dead fire: cold pit, smoke wisp.
    ctx.fillStyle = 'rgba(120,120,130,0.5)';
    ctx.beginPath();
    ctx.arc(x, y - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FIRE OUT — press F near it', x, y - 58);
  }
}

// Signal pyre: a tall stack of wood with a roaring flame — the win.
function drawPyre(x, y, t, pal) {
  ctx.fillStyle = '#5d4023';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.roundRect(x - 34 + i * 4, y - 26 + i * 8, 68 - i * 8, 9, 4);
    ctx.fill();
    ctx.stroke();
  }
  const flick = 1 + Math.sin(t * 8) * 0.15 + Math.sin(t * 19) * 0.1;
  ctx.fillStyle = pal.fire;
  ctx.beginPath();
  ctx.moveTo(x - 20 * flick, y - 24);
  ctx.quadraticCurveTo(x - 14 * flick, y - 70 * flick, x, y - 88 * flick);
  ctx.quadraticCurveTo(x + 14 * flick, y - 70 * flick, x + 20 * flick, y - 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.fireCore;
  ctx.beginPath();
  ctx.moveTo(x - 10 * flick, y - 24);
  ctx.quadraticCurveTo(x - 6, y - 50 * flick, x, y - 62 * flick);
  ctx.quadraticCurveTo(x + 6, y - 50 * flick, x + 10 * flick, y - 24);
  ctx.closePath();
  ctx.fill();
  // Smoke curling up.
  ctx.fillStyle = 'rgba(200,200,210,0.4)';
  for (let i = 0; i < 3; i += 1) {
    const sy = y - 96 - i * 14 - ((t * 12 + i * 20) % 20);
    ctx.beginPath();
    ctx.arc(x + Math.sin(t + i * 2) * 8, sy, 6 + i * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SIGNAL PYRE — LIT!', x, y - 116);
}

// Ashwraith: a smoky violet wisp with burning red eyes and an ember core.
// Elders are bigger, with violet eyes and a crown of embers.
function drawWraith(x, y, w, pal) {
  const s = w.size;
  const bob = Math.sin(game.time * 3 + w.x) * 3;
  const elder = w.kind === 'elder';
  const body = elder ? '#241040' : '#1a1030';
  // v3 legibility: brighter outlines + thicker stroke so wraiths (Elder
  // especially) read at thumbnail size against the night.
  const edge = elder ? '#d9a0ff' : '#9a6bff';
  const eye = elder ? '#c07bff' : '#ff3b30';
  // Wavy wisp body, cream-edged so it reads against the dark.
  ctx.fillStyle = body;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 24 * s, y + 18 + bob);
  ctx.quadraticCurveTo(x - 28 * s, y - 10 + bob, x - 12 * s, y - 26 * s + bob);
  ctx.quadraticCurveTo(x, y - 38 * s + bob, x + 12 * s, y - 26 * s + bob);
  ctx.quadraticCurveTo(x + 28 * s, y - 10 + bob, x + 24 * s, y + 18 + bob);
  ctx.quadraticCurveTo(x + 12 * s, y + 8 + bob, x, y + 18 + bob);
  ctx.quadraticCurveTo(x - 12 * s, y + 8 + bob, x - 24 * s, y + 18 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Ember core in the chest.
  const pulse = 0.6 + Math.sin(game.time * 5 + w.y) * 0.4;
  ctx.fillStyle = `rgba(255, 90, 20, ${pulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(x, y - 6 + bob, 7 * s, 0, Math.PI * 2);
  ctx.fill();
  // Burning red eyes.
  const dir = game.player.x > w.x ? 1 : -1;
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.arc(x - 8 * s + dir * 2, y - 18 * s + bob, 4.5 * s, 0, Math.PI * 2);
  ctx.arc(x + 8 * s + dir * 2, y - 18 * s + bob, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Telegraph: "!" when it has spotted the Keeper.
  if (w.spotted > 0) {
    ctx.fillStyle = '#ff3b30';
    ctx.font = `bold ${Math.round(26 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 46 * s + bob);
  }
  // HP pips when hurt.
  if (w.hp < (elder ? 5 : 3)) {
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥'.repeat(w.hp), x, y - 46 * s + bob);
  }
  ctx.fillStyle = elder ? '#c07bff' : '#ff8a7a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(elder ? 'ELDER WRAITH' : 'ASHWRAITH', x, y + 34);
}

// The Keeper: hooded, lantern in hand, ~70px tall with a cream outline so
// the player is big, bright and outlined against the ground.
function drawPlayer(x, y, p, pal) {
  const bob = p.moving ? Math.sin(game.time * 10) * 2 : Math.sin(game.time * 2) * 1;
  const K = 1.5; // sprite scale vs the old survivor
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 24 * K, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#2a1a3a';
  ctx.lineWidth = 8;
  const step = p.moving ? Math.sin(game.time * 12) * 7 : 0;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 6);
  ctx.lineTo(x - 8 + step, y + 24 * K);
  ctx.moveTo(x + 8, y + 6);
  ctx.lineTo(x + 8 - step, y + 24 * K);
  ctx.stroke();
  // Cloak body (deep teal) with cream outline.
  ctx.fillStyle = '#1f6f5c';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 20 * K, y + 12);
  ctx.quadraticCurveTo(x - 22 * K, y - 14, x, y - 20);
  ctx.quadraticCurveTo(x + 22 * K, y - 14, x + 20 * K, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Belt + ember buckle.
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(x - 20 * K, y - 2, 40 * K, 6);
  ctx.fillStyle = '#ff9a2a';
  ctx.beginPath();
  ctx.arc(x, y + 1, 4, 0, Math.PI * 2);
  ctx.fill();
  // Hooded head.
  ctx.fillStyle = '#1f6f5c';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y - 34, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(x + p.face * 3, y - 32, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(x - 4 + p.face * 2, y - 33, 2, 0, Math.PI * 2);
  ctx.arc(x + 4 + p.face * 2, y - 33, 2, 0, Math.PI * 2);
  ctx.fill();
  // Ember axe in hand, swinging when gathering/fighting.
  const swingAngle = p.swing > 0 ? (1 - p.swing / p.swingMax) * -1.4 : -0.5;
  ctx.save();
  ctx.translate(x + 20 * p.face, y - 8 + bob);
  ctx.rotate(swingAngle * p.face);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14 * p.face, -22);
  ctx.stroke();
  ctx.fillStyle = '#b8bcc4';
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(16 * p.face, -25, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // Lantern in the other hand.
  ctx.fillStyle = '#3a2a18';
  ctx.fillRect(x - 26 * p.face - 4, y - 16 + bob, 8, 12);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(x - 26 * p.face, y - 10 + bob, 5, 0, Math.PI * 2);
  ctx.fill();
  if (p.hasTorch) {
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.arc(x - 26 * p.face, y - 22 + bob, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hurt flash ring.
  if (p.hurtFlash > 0) {
    ctx.strokeStyle = `rgba(255, 60, 60, ${Math.min(1, p.hurtFlash * 2)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y - 10, 38, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Name tag so the Keeper reads instantly in a screenshot.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KEEPER', x, y - 58 + bob);
}

// Red edge arrows toward wraiths that are off-screen: the camera shows the
// danger before it arrives.
function drawEdgeArrows() {
  const cam = game.camera;
  for (const w of game.wraiths.list) {
    const sx = w.x - cam.x;
    const sy = w.y - cam.y;
    if (sx >= 0 && sx <= VIEW_W && sy >= 0 && sy <= VIEW_H) continue;
    const cx = clamp(sx, 30, VIEW_W - 30);
    const cy = clamp(sy, 90, VIEW_H - 90);
    const ang = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - 16);
  }
}

// ---- the loop ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.screen === 'play' && !game.player.dead && !game.frozen) {
    movePlayer(game.player, keys, dt);
    const wasNightBefore = isNight(game.world);
    updateWorld(game.world, dt);
    const night = isNight(game.world);
    // Dusk / dawn banners: the rhythm change is announced.
    if (night && !wasNightBefore) {
      setMessage('NIGHT FALLS — the Ashwraiths are coming! Stay by your fire!');
      game.messageTimer = 5;
      soundGrowl(game.audio);
    } else if (!night && wasNightBefore) {
      setMessage('Dawn breaks — you survived the night!');
      game.messageTimer = 4;
    }
    const fire = nearestFire(game.world, game.player.x, game.player.y);
    const nearFire = fire && fire.dist < FIRE_SAFE_RADIUS;
    const pal = nearestPalisade(game.world, game.player.x, game.player.y);
    const insidePalisade = pal && pal.dist < PALISADE_RADIUS;
    const cold = night && !nearFire && !insidePalisade && !game.player.hasTorch;
    drainNeeds(game.player, dt, { hungry: game.player.hunger <= 0, cold, resting: insidePalisade });
    const hit = updateWraiths(game.wraiths, game.world, game.player, dt, variant);
    if (hit) {
      hurtPlayer(game.player, hit.damage);
      soundHurt(game.audio);
      soundGrowl(game.audio);
      addPopup(game.popups, `-${hit.damage} HP — wraith strike!`, game.player.x, game.player.y - 60, '#ff6b5e');
      setMessage('An Ashwraith struck you! Fight back (click it) or run to your fire!');
    }
    if (game.player.dead) game.screen = 'over';
    if (game.player.pyreLit) game.screen = 'win';
    updateMusic(game.audio, dt, night);
  }
  if (game.messageTimer > 0) game.messageTimer -= dt;
  updatePopups(game.popups, dt);
  // Camera follows the Keeper, clamped to the world.
  const px = game.player.x;
  const py = game.player.y;
  game.camera.x = clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  game.camera.y = clamp(py - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  render();
  requestAnimationFrame(frame);
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWorld();
  drawPopups(ctx, game.popups, game.camera);
  if (game.screen === 'play' || game.screen === 'over' || game.screen === 'win') {
    drawEdgeArrows();
    drawTopBar(ctx, game);
    drawInventory(ctx, game);
    drawObjective(ctx, game);
    if (game.craftOpen) drawCraftMenu(ctx, game);
    drawMessage(ctx, game);
  }
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'over') drawEnd(ctx, game);
  if (game.screen === 'win') drawWin(ctx, game);
}

requestAnimationFrame(frame);

// Debug handle for automated playtests (and nothing else): lets a test read
// the live game state and drive input through the real event handlers.
window.CINDER = { get game() { return game; } };
