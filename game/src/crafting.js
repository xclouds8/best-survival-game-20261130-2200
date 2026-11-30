// crafting.js — the crafting menu: campfire, palisade, signal pyre, ember
// axe, torch. One job: turn gathered resources into things that answer the
// night — and, with the pyre, into the way home.
import { RECIPES, RECIPE_KEYS } from './config.js';

export function canCraft(player, key) {
  const r = RECIPES[key];
  if (!r) return false;
  if (key === 'axe' && player.hasAxe) return false;
  if (key === 'torch' && player.hasTorch) return false;
  if (key === 'pyre' && player.pyreLit) return false;
  return player.wood >= r.wood && player.stone >= r.stone;
}

export function craftCostText(key) {
  const r = RECIPES[key];
  const parts = [];
  if (r.wood > 0) parts.push(`${r.wood} driftwood`);
  if (r.stone > 0) parts.push(`${r.stone} ember-shards`);
  return parts.join(' + ');
}

// Spend the resources and place the result. Returns a message for the HUD,
// or null when the recipe cannot be afforded.
export function craft(world, player, key) {
  if (!canCraft(player, key)) return null;
  const r = RECIPES[key];
  player.wood -= r.wood;
  player.stone -= r.stone;
  if (key === 'campfire') {
    world.fires.push({ x: player.x + 70 * player.face, y: player.y + 46, lit: true, fuel: 100 });
    return { text: 'Campfire built! Its light keeps wraiths back — but it burns wood.', kind: 'campfire' };
  }
  if (key === 'palisade') {
    world.palisades.push({ x: player.x + 90 * player.face, y: player.y + 60 });
    return { text: 'Palisade built! Wraiths cannot cross the ring. Rest here to heal.', kind: 'palisade' };
  }
  if (key === 'pyre') {
    world.pyres.push({ x: player.x + 110 * player.face, y: player.y + 70, lit: true });
    player.pyreLit = true;
    return { text: 'THE SIGNAL PYRE BURNS! The rescue ship is coming!', kind: 'pyre' };
  }
  if (key === 'axe') {
    player.hasAxe = true;
    return { text: 'Ember Axe crafted! Gathering is twice as fast.', kind: 'axe' };
  }
  player.hasTorch = true;
  return { text: 'Torch lit! A small light follows you.', kind: 'torch' };
}

export function craftMenuLines(player) {
  return RECIPE_KEYS.map((key, i) => {
    const r = RECIPES[key];
    const owned = (key === 'axe' && player.hasAxe) || (key === 'torch' && player.hasTorch) || (key === 'pyre' && player.pyreLit);
    return {
      key,
      num: i + 1,
      name: r.name,
      cost: craftCostText(key),
      desc: r.desc,
      affordable: canCraft(player, key),
      owned,
    };
  });
}
