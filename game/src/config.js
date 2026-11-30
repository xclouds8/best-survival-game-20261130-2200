// Cinder Isle — config: every tunable number in one place, plus the two
// presentation variants. Variant A is the dense top-down default; variant B
// (?variant=b) is the high-contrast dusk-forward pass: punchier dusk palette,
// bigger HUD text and bars, larger and more prominent wraiths on the cover.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1800;

// One full day lasts 150 seconds: 90 s of daylight, 60 s of night.
export const DAY_LENGTH = 150;
export const DAYLIGHT_END = 90;

export const PLAYER_SPEED = 215;
export const PLAYER_RADIUS = 17;
export const GATHER_RANGE = 78;
export const CHOP_HITS_DRIFT = 3;
export const MINE_HITS_SHARD = 3;
export const AXE_SPEED_MULT = 2;

export const HUNGER_DRAIN_PER_SEC = 0.55;
export const HEALTH_DRAIN_HUNGRY_PER_SEC = 1.6;
export const HEALTH_DRAIN_COLD_PER_SEC = 2.2;
export const HEALTH_REGEN_PALISADE_PER_SEC = 3.0;
export const GLOWCAP_FOOD = 26;
export const WRAITH_DAMAGE = 12;
export const WRAITH_SPEED = 150;
export const FIRE_SAFE_RADIUS = 170;
export const PALISADE_RADIUS = 130;
// A campfire burns fuel: 100 fuel is a full fire. It drains faster at night,
// and feeding it costs driftwood — the run's central trade-off.
export const FIRE_FUEL_MAX = 100;
export const FIRE_DRAIN_DAY = 0.4;
export const FIRE_DRAIN_NIGHT = 1.6;
export const FIRE_FEED_WOOD = 2;
export const FIRE_FEED_FUEL = 30;

export const RECIPES = {
  campfire: { name: 'Campfire', wood: 5, stone: 3, desc: 'Light + warmth. Wraiths keep back.' },
  palisade: { name: 'Palisade', wood: 8, stone: 4, desc: 'Wraiths cannot cross it. Rest heals.' },
  pyre: { name: 'Signal Pyre', wood: 12, stone: 6, desc: 'Light it and the rescue ship comes.' },
  axe: { name: 'Ember Axe', wood: 3, stone: 2, desc: 'Gather twice as fast.' },
  torch: { name: 'Torch', wood: 2, stone: 0, desc: 'A small light that follows you.' },
};
export const RECIPE_KEYS = ['campfire', 'palisade', 'pyre', 'axe', 'torch'];

// Palettes per variant. Variant B pushes dusk burnt-orange against indigo
// dark, so the day/night rhythm reads even at thumbnail size.
export const PALETTES = {
  a: {
    grass: '#4f7d5a', grassDark: '#42684a', grassLight: '#5f9468',
    dirt: '#6e5638', water: '#2f6f7d', tree: '#2e5d33', treeTop: '#3f7d3a',
    rock: '#8d8d94', rockDark: '#6f6f76', berry: '#c0392b',
    fire: '#ff9a2a', fireCore: '#ffd23e', night: '#0a1226',
    hudBg: 'rgba(20, 26, 18, 0.82)', hudEdge: '#d8c690', hudText: '#f4ecd8',
    barHealth: '#e74c3c', barHunger: '#f39c12', barBack: '#2c2c30',
  },
  b: {
    grass: '#5a8a52', grassDark: '#47703f', grassLight: '#74a95f',
    dirt: '#7d6242', water: '#2a6a80', tree: '#1e4d28', treeTop: '#2f8a3a',
    rock: '#a8a8b0', rockDark: '#7a7a84', berry: '#ff3b30',
    fire: '#ff7a00', fireCore: '#ffe14d', night: '#050a1e',
    hudBg: 'rgba(8, 12, 8, 0.88)', hudEdge: '#ffe9a3', hudText: '#ffffff',
    barHealth: '#ff2e2e', barHunger: '#ffb400', barBack: '#1a1a20',
  },
};

export function variantFromQuery(search) {
  const params = new URLSearchParams(search || '');
  const v = (params.get('variant') || 'a').toLowerCase();
  return v === 'b' ? 'b' : 'a';
}

// HUD scale: variant B draws bars and text ~25% larger.
export function hudScale(variant) {
  return variant === 'b' ? 1.25 : 1.0;
}
