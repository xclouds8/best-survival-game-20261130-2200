// gather.js — chopping driftwood, cracking ember-shards, picking glowcaps.
// One job: turn a click on a nearby node into resources in the backpack.
import { GATHER_RANGE, AXE_SPEED_MULT } from './config.js';
import { dist } from './random.js';
import { KIND_DRIFT, KIND_SHARD, KIND_GLOWCAP } from './world.js';

export function nearestNode(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    if (n.kind === KIND_GLOWCAP && n.caps <= 0) continue;
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best === null ? null : { node: best, dist: bestD };
}

// A click at world position (wx, wy): if a node is in range, hit it.
// Returns an event object the game turns into feedback + sound, or null.
export function gatherAt(world, player, wx, wy) {
  const found = nearestNode(world, wx, wy);
  if (!found || found.dist > GATHER_RANGE + 30) return null;
  const node = found.node;
  player.swing = player.swingMax;
  const hits = player.hasAxe ? AXE_SPEED_MULT : 1;
  node.hp -= hits;
  if (node.kind === KIND_DRIFT) {
    if (node.hp <= 0) {
      player.wood += 3;
      return { type: 'fell', kind: KIND_DRIFT, gain: 3, x: node.x, y: node.y };
    }
    return { type: 'hit', kind: KIND_DRIFT, x: node.x, y: node.y };
  }
  if (node.kind === KIND_SHARD) {
    if (node.hp <= 0) {
      player.stone += 2;
      return { type: 'fell', kind: KIND_SHARD, gain: 2, x: node.x, y: node.y };
    }
    return { type: 'hit', kind: KIND_SHARD, x: node.x, y: node.y };
  }
  // Glowcap cluster: one pick takes one cap, the cluster stays.
  node.caps -= 1;
  player.food += 2;
  if (node.caps <= 0) node.hp = 0;
  return { type: 'pick', kind: KIND_GLOWCAP, gain: 2, x: node.x, y: node.y };
}

// Floating "+3 Driftwood" style popups, spawned by gather/craft events.
export function createPopups() {
  return [];
}

export function addPopup(popups, text, x, y, color) {
  popups.push({ text, x, y, color: color || '#ffe9a3', life: 1.1, max: 1.1 });
  if (popups.length > 24) popups.shift();
}

export function updatePopups(popups, dt) {
  for (let i = popups.length - 1; i >= 0; i -= 1) {
    const p = popups[i];
    p.life -= dt;
    p.y -= 34 * dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
}
