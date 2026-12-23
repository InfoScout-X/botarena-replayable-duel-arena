// Built-in bots. Bot interface: bid(visibleState) -> integer bid or null (pass).
// visibleState: { seed, leg, seat, orderIndex, ordersLeft,
//                 order: { size, ceiling, cost }, ownCapacity, ownScore }
// Every bot is deterministic: same state, same bid. No Math.random anywhere.
'use strict';

function clampBid(wanted, state) {
  const { order, ownCapacity } = state;
  if (ownCapacity < order.size) return null;
  const bid = Math.min(Math.max(Math.round(wanted), order.cost + 1), order.ceiling);
  return bid > order.cost && bid <= order.ceiling ? bid : null;
}

// Sprint: bids the lowest profitable price to win volume early.
function sprintBid(state) {
  return clampBid(state.order.cost + 1, state);
}

// Marge: bids for margin, about two thirds of the way to the ceiling,
// and passes on thin orders where the ceiling barely clears cost.
function margeBid(state) {
  const { order } = state;
  if (order.ceiling - order.cost < 4) return null;
  return clampBid(order.cost + Math.ceil((order.ceiling - order.cost) * 0.65), state);
}

// Taktik v1: adapts to remaining capacity and orders left. Plenty of
// capacity late means bid low to spend it; scarce capacity bids high.
function taktikV1Bid(state) {
  const { order, ownCapacity, ordersLeft } = state;
  const pressure = ownCapacity / Math.max(1, ordersLeft); // capacity per order left
  const share = pressure > 1.2 ? 0.12 : pressure > 0.7 ? 0.38 : 0.72;
  return clampBid(order.cost + Math.max(1, Math.ceil((order.ceiling - order.cost) * share)), state);
}

// Taktik v2: v1 plus endgame and order-size awareness — never strand
// capacity in the last orders, and charge more for big orders.
function taktikV2Bid(state) {
  const { order, ownCapacity, ordersLeft } = state;
  if (ordersLeft <= 4 && ownCapacity >= order.size) {
    return clampBid(order.cost + 1, state); // spend it or lose it
  }
  const pressure = ownCapacity / Math.max(1, ordersLeft);
  let share = pressure > 1.2 ? 0.08 : pressure > 0.7 ? 0.3 : 0.62;
  if (order.size >= 4) share += 0.12;
  if (order.ceiling - order.cost <= 2 && pressure < 0.7) return null;
  return clampBid(order.cost + Math.max(1, Math.ceil((order.ceiling - order.cost) * share)), state);
}

// Zufall-fix: seeded pseudo-random margin, fixed by seed + order index,
// so a replay reproduces every bid exactly.
function zufallFixBid(state) {
  const rand = mulberry32(hashStringToUint32(
    'zufall-fix:' + state.seed + ':' + state.orderIndex));
  const { order } = state;
  if (rand() < 0.12) return null;
  const share = 0.05 + rand() * 0.8;
  return clampBid(order.cost + Math.max(1, Math.ceil((order.ceiling - order.cost) * share)), state);
}

const BUILTIN_BOTS = [
  { id: 'sprint', name: 'Sprint', tagline: 'lowest profitable bid, wins volume', bid: sprintBid },
  { id: 'marge', name: 'Marge', tagline: 'bids for margin, passes thin orders', bid: margeBid },
  { id: 'taktik-v1', name: 'Taktik v1', tagline: 'adapts to capacity and orders left', bid: taktikV1Bid },
  { id: 'taktik-v2', name: 'Taktik v2', tagline: 'v1 + endgame spend-down, big-order premium', bid: taktikV2Bid },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'seeded pseudo-random, replay-safe', bid: zufallFixBid },
];

function botById(id) {
  return BUILTIN_BOTS.find((bot) => bot.id === id) || BUILTIN_BOTS[0];
}

// How to add a bot: write bid(state) -> integer|null, then register it here:
//   registerBot({ id: 'my-bot', name: 'My Bot', tagline: '...', bid: myBid });
// It then appears in Arena, Replay, Leaderboard and Version comparison.
function registerBot(bot) {
  if (!bot || !bot.id || typeof bot.bid !== 'function') {
    throw new Error('registerBot needs { id, name, bid(state) }');
  }
  BUILTIN_BOTS.push(bot);
  return bot;
}
