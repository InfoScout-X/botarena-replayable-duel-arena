// BotArena engine: deterministic sealed-bid delivery duels.
// Rules: 30 orders, size 1-5, ceiling 8-28, each bot starts each leg with
// 24 capacity, cost is 3 points per capacity unit, a valid bid is an integer
// above cost and at or below the ceiling from a bot with enough capacity.
// Lowest valid bid wins; equal bids go to seat 0 (fixed seat priority).
// Winner spends the capacity and earns bid minus cost. The same order
// sequence is played twice with seats swapped; higher total wins.
'use strict';

const ORDERS_PER_DUEL = 30;
const START_CAPACITY = 24;
const COST_PER_UNIT = 3;

function hashStringToUint32(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seedUint32) {
  let a = seedUint32 >>> 0;
  return function nextRandom() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateOrders(seed) {
  const rand = mulberry32(hashStringToUint32('botarena-orders:' + String(seed)));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function validateBid(bid, order, capacityLeft) {
  if (capacityLeft < order.size) {
    return { valid: false, why: 'only ' + capacityLeft + ' capacity left, order needs ' + order.size };
  }
  if (bid === null || bid === undefined) return { valid: false, why: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, why: 'not an integer bid' };
  if (bid <= order.cost) return { valid: false, why: 'at or below cost ' + order.cost };
  if (bid > order.ceiling) return { valid: false, why: 'above ceiling ' + order.ceiling };
  return { valid: true, why: 'valid' };
}

// One leg: seatBots[0] holds seat 0 (wins ties), seatBots[1] holds seat 1.
function playLeg(seed, orders, seatBots, legIndex, totalsBefore) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const legScore = [0, 0];
  const events = [];
  for (const order of orders) {
    const bids = [];
    const checks = [];
    for (let seat = 0; seat < 2; seat++) {
      const bot = seatBots[seat];
      const visibleState = {
        seed: String(seed),
        leg: legIndex,
        seat,
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
        ownCapacity: capacity[seat],
        ownScore: totalsBefore[seat === 0 ? seatBots[0].slot : seatBots[1].slot] + legScore[seat],
      };
      let bid = null;
      try { bid = bot.bid(visibleState); } catch (err) { bid = null; }
      bids.push(bid === undefined ? null : bid);
      checks.push(validateBid(bids[seat], order, capacity[seat]));
    }
    let winnerSeat = null;
    let reason;
    const [c0, c1] = checks;
    if (c0.valid && c1.valid) {
      if (bids[0] < bids[1]) { winnerSeat = 0; reason = 'lowest valid bid (' + bids[0] + ' < ' + bids[1] + ')'; }
      else if (bids[1] < bids[0]) { winnerSeat = 1; reason = 'lowest valid bid (' + bids[1] + ' < ' + bids[0] + ')'; }
      else { winnerSeat = 0; reason = 'equal bids ' + bids[0] + ' — fixed seat priority: seat 0 wins ties'; }
    } else if (c0.valid || c1.valid) {
      winnerSeat = c0.valid ? 0 : 1;
      const loser = 1 - winnerSeat;
      reason = 'only valid bid — ' + seatBots[loser].name + ': ' + checks[loser].why;
    } else {
      reason = 'no valid bid (' + seatBots[0].name + ': ' + checks[0].why + '; ' +
        seatBots[1].name + ': ' + checks[1].why + ') — order goes to nobody';
    }
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - order.cost;
      capacity[winnerSeat] -= order.size;
      legScore[winnerSeat] += profit;
    }
    events.push({
      leg: legIndex,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids: [
        { bot: seatBots[0].id, seat: 0, bid: bids[0], valid: c0.valid, why: c0.why },
        { bot: seatBots[1].id, seat: 1, bid: bids[1], valid: c1.valid, why: c1.why },
      ],
      winner: winnerSeat === null ? null : seatBots[winnerSeat].id,
      winnerSeat,
      profit,
      reason,
      capacityAfter: { [seatBots[0].id]: capacity[0], [seatBots[1].id]: capacity[1] },
      legScoreAfter: { [seatBots[0].id]: legScore[0], [seatBots[1].id]: legScore[1] },
    });
  }
  return {
    leg: legIndex,
    seat0: seatBots[0].id,
    seat1: seatBots[1].id,
    startCapacity: START_CAPACITY,
    events,
    legScore: { [seatBots[0].id]: legScore[0], [seatBots[1].id]: legScore[1] },
    capacityLeft: { [seatBots[0].id]: capacity[0], [seatBots[1].id]: capacity[1] },
  };
}

// A duel: same orders twice, seats swapped in leg 2, capacity reset per leg.
function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const a = { ...botA, slot: 0 };
  const b = { ...botB, slot: 1 };
  const leg1 = playLeg(seed, orders, [a, b], 0, [0, 0]);
  const afterLeg1 = [leg1.legScore[botA.id], leg1.legScore[botB.id]];
  const leg2 = playLeg(seed, orders, [b, a], 1, afterLeg1);
  const totals = {
    [botA.id]: leg1.legScore[botA.id] + leg2.legScore[botA.id],
    [botB.id]: leg1.legScore[botB.id] + leg2.legScore[botB.id],
  };
  const winner = totals[botA.id] === totals[botB.id] ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const log = {
    format: 'botarena/duel-log/v1',
    seed: String(seed),
    bots: [{ id: botA.id, name: botA.name }, { id: botB.id, name: botB.name }],
    rules: {
      orders: ORDERS_PER_DUEL, startCapacityPerLeg: START_CAPACITY,
      costPerUnit: COST_PER_UNIT, tieBreak: 'seat 0 (fixed seat priority)',
      legs: 'same order sequence twice, seats swapped',
    },
    orders,
    legs: [leg1, leg2],
    totals,
    winner,
    result: winner === null ? 'draw' : winner + ' wins ' + totals[botA.id] + '-' + totals[botB.id],
  };
  log.hash = duelLogHash(log);
  return log;
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  return '{' + Object.keys(value).sort()
    .map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = canonicalJson(rest);
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (!log || log.format !== 'botarena/duel-log/v1') {
    throw new Error('Not a botarena/duel-log/v1 log.');
  }
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL ||
      !Array.isArray(log.legs) || log.legs.length !== 2 ||
      log.legs.some((leg) => !Array.isArray(leg.events) || leg.events.length !== ORDERS_PER_DUEL)) {
    throw new Error('Log must hold 30 orders and two legs of 30 events.');
  }
  const recomputed = duelLogHash(log);
  if (log.hash !== recomputed) {
    throw new Error('Log hash mismatch: file says ' + log.hash + ', recomputed ' + recomputed + '.');
  }
  return log;
}

// Round-robin: every pair, both seat orders (two duels per pair, fixed seeds).
function runLeaderboard(bots, baseSeed) {
  const table = bots.map((bot) => ({
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreSum: 0, averageScore: 0,
  }));
  const byId = Object.fromEntries(table.map((row) => [row.id, row]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (let seatOrder = 0; seatOrder < 2; seatOrder++) {
        const first = seatOrder === 0 ? bots[i] : bots[j];
        const second = seatOrder === 0 ? bots[j] : bots[i];
        const seed = String(baseSeed) + '-rr' + pairIndex + '-' + seatOrder;
        const log = runDuel(first, second, seed);
        duels.push({ seed, a: first.id, b: second.id, totals: log.totals, winner: log.winner, hash: log.hash });
        for (const bot of [first, second]) {
          const row = byId[bot.id];
          row.played += 1;
          row.scoreSum += log.totals[bot.id];
          if (log.winner === null) { row.draws += 1; row.leaguePoints += 1; }
          else if (log.winner === bot.id) { row.wins += 1; row.leaguePoints += 3; }
          else row.losses += 1;
        }
      }
      pairIndex += 1;
    }
  }
  for (const row of table) row.averageScore = row.played ? row.scoreSum / row.played : 0;
  table.sort((x, y) => y.leaguePoints - x.leaguePoints ||
    y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { baseSeed: String(baseSeed), table, duels };
}

// Version X vs version Y: same three opponents, same seeds, X/Y in seat A.
// Lists every order whose outcome changed between the two runs.
function compareBotVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  opponents.forEach((opponent, oi) => {
    const seed = seeds[oi % seeds.length];
    const logX = runDuel(botX, opponent, seed);
    const logY = runDuel(botY, opponent, seed);
    totalX += logX.totals[botX.id];
    totalY += logY.totals[botY.id];
    rows.push({
      opponent: opponent.id, opponentName: opponent.name, seed: String(seed),
      scoreX: logX.totals[botX.id], scoreY: logY.totals[botY.id],
      oppVsX: logX.totals[opponent.id], oppVsY: logY.totals[opponent.id],
      diff: logY.totals[botY.id] - logX.totals[botX.id],
      hashX: logX.hash, hashY: logY.hash,
    });
    for (let leg = 0; leg < 2; leg++) {
      for (let oi2 = 0; oi2 < ORDERS_PER_DUEL; oi2++) {
        const ex = logX.legs[leg].events[oi2];
        const ey = logY.legs[leg].events[oi2];
        const outcomeX = ex.winner === null ? 'none' : (ex.winner === botX.id ? 'version' : 'opponent');
        const outcomeY = ey.winner === null ? 'none' : (ey.winner === botY.id ? 'version' : 'opponent');
        const profitX = outcomeX === 'version' ? ex.profit : 0;
        const profitY = outcomeY === 'version' ? ey.profit : 0;
        if (outcomeX !== outcomeY || profitX !== profitY) {
          changedOrders.push({
            opponent: opponent.name, seed: String(seed), leg: leg + 1,
            order: oi2 + 1, size: ex.size, ceiling: ex.ceiling,
            x: outcomeX === 'version' ? 'won +' + profitX : outcomeX === 'opponent' ? 'lost' : 'nobody',
            y: outcomeY === 'version' ? 'won +' + profitY : outcomeY === 'opponent' ? 'lost' : 'nobody',
          });
        }
      }
    }
  });
  return { x: botX.id, y: botY.id, rows, changedOrders, totalX, totalY, diff: totalY - totalX };
}
