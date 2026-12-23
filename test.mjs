// Self-tests for the BotArena engine: determinism, seat swap, rules,
// leaderboard and version comparison. Run: node test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const ctx = vm.createContext({ console });
for (const f of ['game/src/engine.js', 'game/src/bots.js']) {
  vm.runInContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx, { filename: f });
}
vm.runInContext('globalThis.__api = { runDuel, runLeaderboard, compareBotVersions,' +
  ' exportDuelLogJson, importDuelLogJson, botById, BUILTIN_BOTS, generateOrders };', ctx);
const { runDuel, runLeaderboard, compareBotVersions, exportDuelLogJson,
  importDuelLogJson, botById, BUILTIN_BOTS, generateOrders } = ctx.__api;

// Order sequence shape
const orders = generateOrders('20261223');
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5 && o.ceiling >= 8 && o.ceiling <= 28);
  assert.equal(o.cost, o.size * 3);
}
assert.deepEqual(generateOrders('20261223'), orders, 'same seed, same orders');
assert.notDeepEqual(generateOrders('other'), orders);

// Determinism: same seed + bots -> identical log and hash, twice
const a = runDuel(botById('taktik-v2'), botById('sprint'), '20261223');
const b = runDuel(botById('taktik-v2'), botById('sprint'), '20261223');
assert.equal(exportDuelLogJson(a), exportDuelLogJson(b));
assert.equal(a.hash, b.hash);
assert.match(a.hash, /^[0-9a-f]{16}$/);

// Seat swap: same orders both legs, seats exchanged, capacity reset
assert.equal(a.legs.length, 2);
assert.equal(a.legs[0].seat0, 'taktik-v2');
assert.equal(a.legs[1].seat0, 'sprint');
assert.equal(a.legs[0].seat1, a.legs[1].seat0);
for (const leg of a.legs) {
  assert.equal(leg.events.length, 30);
  assert.equal(leg.startCapacity, 24);
  leg.events.forEach((ev, i) => {
    assert.equal(ev.size, orders[i].size);
    assert.equal(ev.ceiling, orders[i].ceiling);
  });
}

// Rules on every event of several duels: validity, winner, profit, capacity
for (const [x, y, seed] of [['sprint', 'marge', '1'], ['zufall-fix', 'taktik-v1', '42'],
    ['marge', 'zufall-fix', '20261223'], ['taktik-v1', 'taktik-v2', '7']]) {
  const log = runDuel(botById(x), botById(y), seed);
  for (const leg of log.legs) {
    const cap = { [leg.seat0]: 24, [leg.seat1]: 24 };
    for (const ev of leg.events) {
      for (const entry of ev.bids) {
        if (entry.valid) {
          assert.ok(Number.isInteger(entry.bid) && entry.bid > ev.cost &&
            entry.bid <= ev.ceiling && cap[entry.bot] >= ev.size);
        }
      }
      const valid = ev.bids.filter((e) => e.valid);
      if (!valid.length) {
        assert.equal(ev.winner, null);
        assert.equal(ev.profit, 0);
      } else {
        const lowest = Math.min(...valid.map((e) => e.bid));
        const tied = valid.filter((e) => e.bid === lowest);
        const expected = tied.length === 2 ? leg.seat0 : tied[0].bot; // seat 0 wins ties
        assert.equal(ev.winner, expected);
        assert.equal(ev.profit, lowest - ev.cost);
        cap[ev.winner] -= ev.size;
      }
      assert.deepEqual({ ...ev.capacityAfter }, cap);
      assert.ok(cap[leg.seat0] >= 0 && cap[leg.seat1] >= 0);
    }
  }
  const totals = { [x]: 0, [y]: 0 };
  log.legs.forEach((leg) => leg.events.forEach((ev) => { if (ev.winner) totals[ev.winner] += ev.profit; }));
  assert.deepEqual({ ...log.totals }, totals);
}

// Export/import round trip + tamper refusal
const imported = importDuelLogJson(exportDuelLogJson(a));
assert.equal(imported.hash, a.hash);
assert.throws(() => importDuelLogJson(exportDuelLogJson(a).replace('"seed": "20261223"', '"seed": "9"')),
  /hash mismatch/);

// Leaderboard: 5 bots, each pair both seat orders -> 20 duels, 8 played each
const board = runLeaderboard(BUILTIN_BOTS, '20261223');
assert.equal(board.duels.length, 20);
for (const row of board.table) {
  assert.equal(row.played, 8);
  assert.equal(row.wins + row.draws + row.losses, 8);
  assert.equal(row.leaguePoints, row.wins * 3 + row.draws);
  assert.ok(Math.abs(row.averageScore - row.scoreSum / 8) < 1e-9);
}
assert.deepEqual(runLeaderboard(BUILTIN_BOTS, '20261223').table, board.table, 'leaderboard deterministic');

// Version comparison: same 3 opponents, same seeds, changed orders listed
const opponents = ['sprint', 'marge', 'zufall-fix'].map(botById);
const cmp = compareBotVersions(botById('taktik-v1'), botById('taktik-v2'),
  opponents, ['20261223', '20261223-b', '20261223-c']);
assert.equal(cmp.rows.length, 3);
assert.equal(cmp.diff, cmp.totalY - cmp.totalX);
assert.equal(cmp.rows.reduce((s, r) => s + r.diff, 0), cmp.diff);
for (const c of cmp.changedOrders) assert.ok(c.order >= 1 && c.order <= 30 && (c.leg === 1 || c.leg === 2));

console.log('BotArena self-tests: all passed');
console.log('sample duel taktik-v2 vs sprint seed 20261223 hash', a.hash, 'totals', a.totals);
console.log('leaderboard', board.table.map((r) => r.name + ' ' + r.leaguePoints + 'pts avg ' + r.averageScore.toFixed(1)).join(' | '));
console.log('compare taktik v1->v2 diff', cmp.diff, 'changed orders', cmp.changedOrders.length);
