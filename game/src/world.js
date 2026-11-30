// world.js — the isle: terrain, resource nodes, the day/night cycle, weather
// and light. One job: own the place the Keeper stands in and how it changes
// over time. The isle is volcanic: black-sand shores, ember-shard crystals,
// glowcap mushrooms, and driftwood washed up on the beaches.
import { DAY_LENGTH, DAYLIGHT_END, WORLD_W, WORLD_H, FIRE_DRAIN_DAY, FIRE_DRAIN_NIGHT } from './config.js';
import { makeRng, range, clamp } from './random.js';

// Node kinds the Keeper can gather from.
export const KIND_DRIFT = 'driftwood';
export const KIND_SHARD = 'ember-shard';
export const KIND_GLOWCAP = 'glowcap';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    time: 8, // seconds into the current day (starts mid-morning)
    day: 1,
    weather: 'clear', // clear | rain | ash
    weatherTimer: 40,
    rainDrops: [],
    ashMotes: [],
    nodes: [],
    fires: [], // built campfires {x, y, lit, fuel}
    palisades: [], // built palisade rings {x, y}
    pyres: [], // built signal pyres {x, y, lit}
    ponds: [],
  };

  // A tide pool in the north-west, for a landmark the camera can show.
  world.ponds.push({ x: 420, y: 300, rx: 190, ry: 120 });

  // Scatter driftwood, ember-shards and glowcaps, kept clear of the spawn
  // clearing and of the tide pool so the opening frame is readable.
  const spawn = { x: WORLD_W / 2, y: WORLD_H / 2 };
  function clearOfSpawnAndPond(x, y, r) {
    const dSpawn = Math.hypot(x - spawn.x, y - spawn.y);
    if (dSpawn < 260) return false;
    for (const p of world.ponds) {
      const nx = (x - p.x) / (p.rx + r);
      const ny = (y - p.y) / (p.ry + r);
      if (nx * nx + ny * ny < 1) return false;
    }
    return true;
  }
  function scatter(kind, count, minR) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = range(rng, 80, WORLD_W - 80);
      const y = range(rng, 80, WORLD_H - 80);
      if (!clearOfSpawnAndPond(x, y, minR)) continue;
      world.nodes.push({
        kind,
        x, y,
        hp: kind === KIND_DRIFT ? 3 : kind === KIND_SHARD ? 3 : 1,
        maxHp: kind === KIND_DRIFT ? 3 : kind === KIND_SHARD ? 3 : 1,
        sway: rng() * Math.PI * 2,
        size: range(rng, 0.85, 1.25),
        caps: kind === KIND_GLOWCAP ? 3 : 0,
      });
      placed += 1;
    }
  }
  scatter(KIND_DRIFT, 70, 46);
  scatter(KIND_SHARD, 34, 40);
  scatter(KIND_GLOWCAP, 26, 40);
  return world;
}

// Fraction of the day that has passed, 0..1. Day 0..90s is daylight.
export function dayFraction(world) {
  return clamp(world.time / DAY_LENGTH, 0, 1);
}

export function isNight(world) {
  return world.time >= DAYLIGHT_END;
}

// 0 = pitch dark, 1 = full daylight. Smooth dawn/dusk ramps at both ends.
export function daylight(world) {
  const t = world.time;
  if (t < 6) return 0.25 + (t / 6) * 0.75; // dawn
  if (t < DAYLIGHT_END - 12) return 1;
  if (t < DAYLIGHT_END) return 1 - ((t - (DAYLIGHT_END - 12)) / 12) * 0.75;
  if (t < DAY_LENGTH - 8) return 0.25;
  return 0.25 + ((t - (DAY_LENGTH - 8)) / 8) * 0.75; // next dawn
}

export function updateWorld(world, dt) {
  world.time += dt;
  if (world.time >= DAY_LENGTH) {
    world.time -= DAY_LENGTH;
    world.day += 1;
    // Glowcaps regrow overnight; the world stays survivable.
    for (const n of world.nodes) {
      if (n.kind === KIND_GLOWCAP && n.caps < 3) n.caps = 3;
    }
  }
  // A campfire burns its fuel — faster at night. A fire at zero fuel dies.
  for (const f of world.fires) {
    if (!f.lit) continue;
    f.fuel -= (isNight(world) ? FIRE_DRAIN_NIGHT : FIRE_DRAIN_DAY) * dt;
    if (f.fuel <= 0) {
      f.fuel = 0;
      f.lit = false;
    }
  }
  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    world.weatherTimer = 35 + Math.random() * 30;
    const roll = Math.random();
    world.weather = roll < 0.5 ? 'clear' : roll < 0.75 ? 'rain' : 'ash';
    if (world.weather === 'rain') {
      world.rainDrops = [];
      for (let i = 0; i < 90; i += 1) {
        world.rainDrops.push({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.6 });
      }
    }
    if (world.weather === 'ash') {
      world.ashMotes = [];
      for (let i = 0; i < 70; i += 1) {
        world.ashMotes.push({ x: Math.random(), y: Math.random(), s: 0.2 + Math.random() * 0.4, drift: Math.random() * 0.3 });
      }
    }
  }
  if (world.weather === 'rain') {
    for (const d of world.rainDrops) {
      d.y += dt * d.s * 1.4;
      d.x += dt * 0.12;
      if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
    }
  }
  if (world.weather === 'ash') {
    for (const m of world.ashMotes) {
      m.y += dt * m.s * 0.25;
      m.x += dt * m.drift * 0.2;
      if (m.y > 1.05) { m.y = -0.05; m.x = Math.random(); }
      if (m.x > 1.05) m.x = -0.05;
    }
  }
}

// The nearest lit campfire to a point, or null.
export function nearestFire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of world.fires) {
    if (!f.lit) continue;
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best === null ? null : { fire: best, dist: bestD };
}

// The nearest palisade ring to a point, or null.
export function nearestPalisade(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.palisades) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best === null ? null : { palisade: best, dist: bestD };
}
