// wraiths.js — the Ashwraiths. They spawn at night, drawn to firelight the
// way moths are drawn to a lamp, and hunt the Keeper. Campfire light and the
// palisade ring hold them back. One job: own the danger that makes the
// day/night rhythm matter.
import { WRAITH_SPEED, WRAITH_DAMAGE, FIRE_SAFE_RADIUS, PALISADE_RADIUS, WORLD_W, WORLD_H } from './config.js';
import { dist, clamp } from './random.js';
import { isNight, nearestFire, nearestPalisade } from './world.js';

export function createWraiths() {
  return { list: [], spawnTimer: 6 };
}

function spawnWraith(wraiths, world, player, variant) {
  // Spawn at the edge of the camera's view, out of the dark.
  const angle = Math.random() * Math.PI * 2;
  const r = 520 + Math.random() * 160;
  const x = clamp(player.x + Math.cos(angle) * r, 40, WORLD_W - 40);
  const y = clamp(player.y + Math.sin(angle) * r, 40, WORLD_H - 40);
  const elder = Math.random() < 0.25;
  wraiths.list.push({
    x, y,
    hp: elder ? 5 : 3,
    speed: WRAITH_SPEED * (elder ? 0.8 : 0.9 + Math.random() * 0.25),
    attackCooldown: 0,
    spotted: 0, // telegraph timer: "!" above its head when it spots the Keeper
    kind: elder ? 'elder' : 'wraith',
    size: variant === 'b' ? 1.35 : 1.0,
  });
}

export function updateWraiths(wraiths, world, player, dt, variant) {
  // Wraiths only spawn at night, more of them the later the night count.
  if (isNight(world)) {
    wraiths.spawnTimer -= dt;
    const want = Math.min(2 + world.day, 6);
    if (wraiths.spawnTimer <= 0 && wraiths.list.length < want) {
      spawnWraith(wraiths, world, player, variant);
      wraiths.spawnTimer = 7 + Math.random() * 5;
    }
  }
  const fire = nearestFire(world, player.x, player.y);
  const pal = nearestPalisade(world, player.x, player.y);
  const nearFire = fire && fire.dist < FIRE_SAFE_RADIUS;
  const insidePalisade = pal && pal.dist < PALISADE_RADIUS;
  for (let i = wraiths.list.length - 1; i >= 0; i -= 1) {
    const w = wraiths.list[i];
    if (w.attackCooldown > 0) w.attackCooldown -= dt;
    if (w.spotted > 0) w.spotted -= dt;
    const d = dist(w.x, w.y, player.x, player.y);
    if (d < 420 && w.spotted <= 0) w.spotted = 0.9; // telegraph: it has seen you
    // Firelight and the palisade push wraiths back: they circle outside the
    // safe radius instead of charging in.
    let tx = player.x;
    let ty = player.y;
    if ((nearFire || insidePalisade) && d < FIRE_SAFE_RADIUS + 60) {
      const ang = Math.atan2(w.y - player.y, w.x - player.x) + dt * 0.6;
      tx = player.x + Math.cos(ang) * (FIRE_SAFE_RADIUS + 40);
      ty = player.y + Math.sin(ang) * (FIRE_SAFE_RADIUS + 40);
    }
    const dd = dist(w.x, w.y, tx, ty);
    if (dd > 1) {
      const step = Math.min(w.speed * dt, dd);
      w.x += ((tx - w.x) / dd) * step;
      w.y += ((ty - w.y) / dd) * step;
    }
    if (d < 48 && w.attackCooldown <= 0) {
      w.attackCooldown = 1.1;
      w.spotted = 0.4;
      return { hit: true, damage: WRAITH_DAMAGE, x: w.x, y: w.y };
    }
  }
  // Dawn breaks the hunt: surviving wraiths burn away at first light.
  if (!isNight(world) && wraiths.list.length > 0) {
    wraiths.list = wraiths.list.filter((w) => Math.random() > dt * 0.5);
  }
  return null;
}

// A click on a wraith swings at it; returns the wraith hit, or null.
export function attackWraith(wraiths, player, wx, wy) {
  let best = null;
  let bestD = Infinity;
  for (const w of wraiths.list) {
    const d = dist(wx, wy, w.x, w.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  if (!best || bestD > 100) return null;
  player.swing = player.swingMax;
  best.hp -= player.hasAxe ? 2 : 1;
  if (best.hp <= 0) {
    wraiths.list.splice(wraiths.list.indexOf(best), 1);
    return { type: 'kill', x: best.x, y: best.y, kind: best.kind };
  }
  return { type: 'hit', x: best.x, y: best.y, kind: best.kind };
}
