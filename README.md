# Cinder Isle — a survival game

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/xclouds8/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/xclouds8/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A survival game for the [make.fun best-survival-game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

You are the Keeper of Emberkeep, stranded on an ember island. Fire is life
— and bait. Gather driftwood, ember-shards and glowcaps by day, craft a
campfire, a palisade and finally a signal pyre, and survive the Ashwraiths
that hunt at night. Keep the fire fed or freeze in the dark.

## How it plays

- **Day (90s):** gather — chop driftwood, crack ember-shards, pick glowcaps.
  Eat glowcaps to restore hunger.
- **Craft:** campfire, palisade ring (wraiths cannot cross, rest heals),
  ember axe, torch, and the signal pyre — light it to win.
- **Night (60s):** Ashwraiths close in. Fight them off or shelter behind the
  palisade. The fire burns fuel faster at night; feed it with driftwood (F)
  or it dies and the cold takes you.
- **Win:** light the signal pyre and survive until dawn breaks.
  **Lose:** health or hunger hits zero, or the ember dies.

Controls: WASD move, mouse click gather/fight, E eat, C craft menu, F feed
the fire, R restart. Day/night cycle, weather, dusk/dawn banners, and an
off-screen threat indicator are all in the HUD.

## Structure

One clear job per file under `game/src/`: `config`, `random`, `world`,
`player`, `gather`, `crafting`, `threat` (wraiths), `hud`, `audio`, `main`.
`main.ts` copies `game/` and `screenshots/` to the output directory and
writes the dossier via the unchanged `vendor/makefun-game.ts`.

## Run it

Open `game/index.html` in a browser, or serve the folder with any static
server. No network requests — everything is local.
