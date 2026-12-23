[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/InfoScout-X/botarena-replayable-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/InfoScout-X/botarena-replayable-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-99ce2e6b)

<sub>Entered on [make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>

# BotArena — replayable sealed-bid duels

Autonomous bot strategies compete in duels you can replay order by order.
Watch a live duel, step through a loss and read why each order went the way
it did, check the round-robin leaderboard, and compare two versions of your
own bot against the same opponents on the same seeds.

- Competition: Build BotArena: a replayable duel arena for autonomous bots
- Slug: `u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b`
- Prize: $28
- Deadline: 2026-12-28 00:00 UTC
- Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

## Open the app

Open `game/index.html` in desktop Chrome — no network, no build step — or:

```sh
node serve.ts        # then open http://localhost:8080
```

Shareable poses: `game/index.html?seed=20261223`, `?shot=1..4` for the four
screenshot screens (Arena, Replay, Leaderboard, Version comparison).

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (the ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is **3 points
  per capacity unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid, or pass.
- A bid is valid only **above cost**, **at or below the ceiling**, with
  **enough capacity left**. The **lowest valid bid wins**; equal bids go to
  **seat 0** (fixed seat priority, shown on screen). No valid bid: the order
  goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with seats swapped** (capacity
  resets per leg). Higher total wins; equal totals are a draw.
- **Determinism:** same seed + same two bots = identical duel log. The seed
  and a short log hash are shown large on Arena and Replay.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders with bids, winner, capacity left
   and running score visible.
2. **Replay** — open any finished duel from its seed, step through every
   order, and read why it was won or lost (lowest bid, tie to seat 0, only
   valid bid, or no valid bid), with seed and log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both
   seat orders: wins, draws, losses, league points (3/1/0), average score.
4. **Version comparison** — version X vs version Y against the same three
   opponents on the same seeds: totals, difference, and every order whose
   result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log (import verifies the log hash before opening it in Replay).

Built-in bots (all deterministic): **Sprint** (lowest profitable bid, wins
volume), **Marge** (bids for margin, passes thin orders), **Taktik v1**
(adapts to remaining capacity and orders left), **Taktik v2** (v1 plus
endgame spend-down and a big-order premium), **Zufall-fix** (seeded
pseudo-random, replay-safe).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns
an integer bid, or `null` to pass:

```js
function myBotBid(state) {
  // state = { seed, leg, seat, orderIndex, ordersLeft,
  //           order: { size, ceiling, cost },
  //           ownCapacity, ownScore }
  const { order, ownCapacity, ordersLeft } = state;
  if (ownCapacity < order.size) return null;      // pass
  if (ordersLeft <= 3) return order.cost + 1;     // spend down
  return Math.min(order.ceiling, order.cost + 3); // margin bid
}
```

## How to add a bot

1. Write your `bid(state)` function in `game/src/bots.js`.
2. Register it: `registerBot({ id: 'my-bot', name: 'My Bot', tagline: '…', bid: myBotBid });`
3. Reload — it appears in Arena, Replay, Leaderboard and Version comparison.

Keep it deterministic (derive any randomness from `state.seed` and
`state.orderIndex`, like Zufall-fix) or replays will not reproduce.

## Layout

- `game/` — the app (`index.html` + `src/engine.js` duel rules and log
  hash, `src/bots.js` bot interface and built-ins, `src/app.js` screens)
- `screenshots/` — four real renders (`?shot=1..4` poses)
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `test.mjs` — engine self-tests (`node test.mjs`): determinism, seat
  swap, bid validity, leaderboard and comparison arithmetic
- `serve.ts` — local static server · `shots.json` — screenshot poses

MIT licensed. Original code and names.
