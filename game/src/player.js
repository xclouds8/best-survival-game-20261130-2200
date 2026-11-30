// player.js — the survivor: movement, health, hunger and the inventory.
// One job: own the survivor's body and backpack.
import { PLAYER_SPEED, PLAYER_RADIUS, WORLD_W, WORLD_H, GLOWCAP_FOOD } from './config.js';
import { clamp } from './random.js';

export function createPlayer() {
  return {
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    vx: 0, vy: 0,
    face: 1, // 1 = right, -1 = left
    moving: false,
    swing: 0, // axe-swing animation timer, seconds
    swingMax: 0.28,
    health: 100,
    hunger: 100,
    wood: 0,
    stone: 0,
    food: 2, // berries carried
    hasAxe: false,
    hasTorch: false,
    pyreLit: false,
    hurtFlash: 0,
    eatFlash: 0,
    dead: false,
  };
}

export function movePlayer(player, keys, dt) {
  let dx = 0;
  let dy = 0;
  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  if (len > 0) {
    dx /= len;
    dy /= len;
    if (dx !== 0) player.face = dx > 0 ? 1 : -1;
    player.x = clamp(player.x + dx * PLAYER_SPEED * dt, PLAYER_RADIUS, WORLD_W - PLAYER_RADIUS);
    player.y = clamp(player.y + dy * PLAYER_SPEED * dt, PLAYER_RADIUS, WORLD_H - PLAYER_RADIUS);
  }
  if (player.swing > 0) player.swing -= dt;
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
  if (player.eatFlash > 0) player.eatFlash -= dt;
}

export function drainNeeds(player, dt, { hungry, cold, resting }) {
  player.hunger = clamp(player.hunger - 0.55 * dt, 0, 100);
  if (player.hunger <= 0) {
    player.health = clamp(player.health - 1.6 * dt, 0, 100);
  }
  if (cold) {
    player.health = clamp(player.health - 2.2 * dt, 0, 100);
  }
  if (resting && player.health < 100) {
    player.health = clamp(player.health + 3.0 * dt, 0, 100);
  }
  if (player.health <= 0) player.dead = true;
}

export function eatGlowcap(player) {
  if (player.food <= 0 || player.hunger >= 100) return false;
  player.food -= 1;
  player.hunger = clamp(player.hunger + GLOWCAP_FOOD, 0, 100);
  player.eatFlash = 0.6;
  return true;
}

export function hurtPlayer(player, amount) {
  player.health = clamp(player.health - amount, 0, 100);
  player.hurtFlash = 0.5;
  if (player.health <= 0) player.dead = true;
}

// Inventory slots the HUD draws as a 4-slot hotbar: axe, driftwood,
// glowcaps, ember-shards. Torch is a state, shown as a badge, not a slot.
export function inventorySlots(player) {
  return [
    { key: 'axe', label: 'Axe', count: player.hasAxe ? 1 : 0, icon: 'axe' },
    { key: 'wood', label: 'Driftwood', count: player.wood, icon: 'log' },
    { key: 'food', label: 'Glowcap', count: player.food, icon: 'glowcap' },
    { key: 'stone', label: 'Shard', count: player.stone, icon: 'rock' },
  ];
}
