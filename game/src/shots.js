// shots.js — staged scenes behind ?shot=cover|day|craft|title|win. Each one sets
// the real game state deterministically (same seed, same placements), then
// the normal render loop draws it: every screenshot is a genuine render of
// the game's own code, just started from a chosen moment. The cover is the
// most dangerous moment, not a calm establishing shot: Night 2, wraiths
// closing in on a burning-low campfire, the Keeper mid-swing.
import { WORLD_W, WORLD_H } from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createWraiths } from './wraiths.js';

function baseGame(variant) {
  const world = createWorld(20261130);
  const player = createPlayer();
  const wraiths = createWraiths();
  player.x = WORLD_W / 2;
  player.y = WORLD_H / 2;
  return { world, player, wraiths, variant };
}

function buildCamp(player, world, opts) {
  // A campfire in front of the Keeper and a palisade ring around the camp,
  // as if the player had already gathered and built them. opts may move the
  // camp (fireDx/palDx) so a staged shot keeps it clear of the craft menu.
  const fuel = opts && opts.fuel !== undefined ? opts.fuel : 100;
  const fireDx = opts && opts.fireDx !== undefined ? opts.fireDx : 95;
  const fireDy = opts && opts.fireDy !== undefined ? opts.fireDy : 60;
  const palDx = opts && opts.palDx !== undefined ? opts.palDx : 0;
  const palDy = opts && opts.palDy !== undefined ? opts.palDy : 40;
  world.fires.push({ x: player.x + fireDx, y: player.y + fireDy, lit: true, fuel });
  world.palisades.push({ x: player.x + palDx, y: player.y + palDy });
  player.wood = 14;
  player.stone = 9;
  player.food = 6;
}

function placeWraiths(wraiths, player, variant) {
  // Wraiths closing in from three sides, inside the camera frame, one
  // already spotted with its "!" telegraph up.
  const spots = [
    { x: player.x + 330, y: player.y - 130, kind: 'wraith', spotted: 0.9 },
    { x: player.x - 360, y: player.y - 60, kind: 'wraith', spotted: 0 },
    { x: player.x + 240, y: player.y + 190, kind: 'elder', spotted: 0.9 },
  ];
  for (const s of spots) {
    wraiths.list.push({
      x: s.x, y: s.y, hp: s.kind === 'elder' ? 5 : 3,
      speed: 150, attackCooldown: 0, spotted: s.spotted,
      kind: s.kind, size: variant === 'b' ? 1.35 : 1.0,
    });
  }
  wraiths.spawnTimer = 8;
}

export function stageShot(name, variant) {
  const game = baseGame(variant);
  const { world, player, wraiths } = game;
  if (name === 'cover') {
    // The dangerous moment: Night 2, fire burning low, wraiths at the edge
    // of the light, Keeper mid-swing. Full HUD, built camp, gathered stock.
    world.time = 100; // deep night (day is 150 s, night starts at 90)
    world.day = 2;
    world.weather = 'ash';
    buildCamp(player, world, { fuel: 34 });
    player.hasAxe = true;
    player.hasTorch = true;
    placeWraiths(wraiths, player, variant);
    player.health = 68;
    player.hunger = 58;
    game.stats = { wood: 42, banished: 3 };
    return { ...game, screen: 'play', craftOpen: false, message: 'NIGHT 2 — feed the fire or the dark takes you!', messageTimer: 4 };
  }
  if (name === 'day') {
    world.time = 30; // bright morning
    world.day = 1;
    // Camp built to the LEFT of the Keeper: the craft menu opens on the
    // right half of the frame, so the campfire + palisade stay visible
    // beside it instead of hiding behind the panel.
    buildCamp(player, world, { fireDx: -220, fireDy: 60, palDx: -220, palDy: 40 });
    player.hasAxe = true;
    // No wraiths by day: they burn away at dawn. The day shot proves the
    // bright half of the cycle, the camp, and the gathered stock — now with
    // the craft menu open, all 5 recipes + costs on screen (wood 14 /
    // shards 9 affords campfire, palisade, pyre and torch; axe OWNED).
    // No message banner: it would overlap the menu's top corner.
    player.health = 94;
    player.hunger = 78;
    game.stats = { wood: 18, banished: 0 };
    return { ...game, screen: 'play', craftOpen: true, message: '', messageTimer: 0 };
  }
  if (name === 'craft') {
    world.time = 62; // late afternoon, golden light
    world.day = 1;
    buildCamp(player, world);
    player.wood = 11;
    player.stone = 7;
    player.food = 4;
    player.hasAxe = true;
    game.stats = { wood: 25, banished: 1 };
    return { ...game, screen: 'play', craftOpen: true, message: '', messageTimer: 0 };
  }
  if (name === 'win') {
    // The rescued moment: dawn of Day 4, the signal pyre lit, the rescue
    // ship on the horizon. Full HUD + end screen + stats, all legible.
    world.time = 6; // just past the dawn ramp: full daylight
    world.day = 4; // survived 3 nights
    world.weather = 'clear';
    buildCamp(player, world, { fuel: 100 });
    // Pyre off to the lower-left, clear of the big end-screen title, so
    // its flame and SIGNAL PYRE label read in the frame.
    world.pyres.push({ x: player.x - 300, y: player.y + 170, lit: true });
    player.pyreLit = true;
    player.hasAxe = true;
    player.hasTorch = true;
    player.health = 82;
    player.hunger = 71;
    game.stats = { wood: 58, banished: 7 };
    return { ...game, screen: 'win', craftOpen: false, message: 'The rescue ship saw the pyre — dawn breaks!', messageTimer: 4 };
  }
  if (name === 'title') {
    world.time = 12; // bright morning behind the title
    return { ...game, screen: 'title', craftOpen: false, message: '', messageTimer: 0 };
  }
  // Default: the cover.
  return stageShot('cover', variant);
}
