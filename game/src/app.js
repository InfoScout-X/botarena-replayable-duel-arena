// BotArena screens: Arena, Replay, Leaderboard, Version comparison, Developer.
// All screens are driven by the real engine in engine.js — no mock data.
'use strict';

const state = {
  screen: 'arena',
  aId: 'taktik-v2',
  bId: 'sprint',
  seed: '20261223',
  log: null,
  cursor: 0, // orders revealed, 0..60 (30 orders x 2 legs)
  playing: false,
  timer: null,
  compareX: 'taktik-v1',
  compareY: 'taktik-v2',
};

const $ = (sel, root) => (root || document).querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function newDuel() {
  state.log = runDuel(botById(state.aId), botById(state.bId), state.seed);
  state.cursor = 0;
  stopPlay();
}
function flatEvents() {
  return state.log.legs.flatMap((leg) => leg.events);
}
function botName(id) {
  const inLog = state.log.bots.find((b) => b.id === id);
  return inLog ? inLog.name : botById(id).name;
}
function botTagline(id) {
  const bot = BUILTIN_BOTS.find((b) => b.id === id);
  return bot ? bot.tagline : 'from imported duel log';
}
function runningTotals(upto) {
  const totals = { [state.log.bots[0].id]: 0, [state.log.bots[1].id]: 0 };
  flatEvents().slice(0, upto).forEach((ev) => {
    if (ev.winner) totals[ev.winner] += ev.profit;
  });
  return totals;
}
function botOptions(selected) {
  return BUILTIN_BOTS.map((b) =>
    '<option value="' + b.id + '"' + (b.id === selected ? ' selected' : '') + '>' +
    esc(b.name) + '</option>').join('');
}
function seedHashBanner(big, note) {
  return '<div class="seedhash' + (big ? ' big' : '') + '">' +
    '<div><div class="k">Seed</div><div class="v">' + esc(state.log.seed) + '</div></div>' +
    '<div><div class="k">Duel-log hash</div><div class="v">#' + state.log.hash.slice(0, 12) + '</div></div>' +
    '<div class="note">' + note + '</div></div>';
}
function duelControls(prefix) {
  return '<div class="controls">' +
    '<label>Bot A<select id="' + prefix + '-a">' + botOptions(state.aId) + '</select></label>' +
    '<label>Bot B<select id="' + prefix + '-b">' + botOptions(state.bId) + '</select></label>' +
    '<label>Seed<input type="text" id="' + prefix + '-seed" value="' + esc(state.seed) + '"></label>' +
    '<button class="btn" id="' + prefix + '-open">' +
    (prefix === 'replay' ? 'Open replay' : 'New duel') + '</button></div>';
}
function bindDuelControls(prefix, after) {
  $('#' + prefix + '-open').addEventListener('click', () => {
    state.aId = $('#' + prefix + '-a').value;
    state.bId = $('#' + prefix + '-b').value;
    state.seed = $('#' + prefix + '-seed').value.trim() || '1';
    newDuel();
    if (after) after();
    renderAll();
  });
}
function transport(prefix) {
  return '<div class="transport">' +
    '<button class="btn ghost" id="' + prefix + '-back">&larr; Step back</button>' +
    '<button class="btn" id="' + prefix + '-play">' + (state.playing ? 'Pause' : 'Play') + '</button>' +
    '<button class="btn ghost" id="' + prefix + '-fwd">Step forward &rarr;</button>' +
    '<input type="range" id="' + prefix + '-range" min="0" max="60" value="' + state.cursor + '">' +
    '<span class="pos">' + state.cursor + ' / 60 orders</span></div>';
}
function bindTransport(prefix) {
  $('#' + prefix + '-back').addEventListener('click', () => { stopPlay(); setCursor(state.cursor - 1); });
  $('#' + prefix + '-fwd').addEventListener('click', () => { stopPlay(); setCursor(state.cursor + 1); });
  $('#' + prefix + '-play').addEventListener('click', () => state.playing ? stopPlayAndRender() : startPlay());
  $('#' + prefix + '-range').addEventListener('input', (e) => { stopPlay(); setCursor(Number(e.target.value)); });
}
function setCursor(n) {
  state.cursor = Math.max(0, Math.min(60, n));
  renderAll();
}
function startPlay() {
  if (state.cursor >= 60) state.cursor = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.cursor >= 60) { stopPlayAndRender(); return; }
    state.cursor += 1;
    renderAll();
  }, 650);
  renderAll();
}
function stopPlay() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}
function stopPlayAndRender() { stopPlay(); renderAll(); }

function currentEvent() {
  return state.cursor > 0 ? flatEvents()[state.cursor - 1] : null;
}
function bidText(entry) {
  return entry.bid === null ? 'PASS' : String(entry.bid);
}
function botPanel(botId, seatLabel, ev, totals) {
  const entry = ev ? ev.bids.find((x) => x.bot === botId) : null;
  const won = ev && ev.winner === botId;
  const capacity = ev ? ev.capacityAfter[botId] : START_CAPACITY;
  const maxScore = Math.max(40, totals[state.log.bots[0].id], totals[state.log.bots[1].id]);
  return '<div class="botpanel' + (won ? ' winner' : '') + '">' +
    '<div class="seat">' + seatLabel + '</div>' +
    '<div class="name">' + esc(botName(botId)) + '</div>' +
    '<div class="tag">' + esc(botTagline(botId)) + '</div>' +
    '<div class="bidnum">' + (entry ? bidText(entry) : '—') +
    (entry && entry.bid !== null ? '<small> pts bid</small>' : '') + '</div>' +
    '<div class="verdict ' + (won ? 'win' : 'lose') + '">' +
    (!ev ? 'waiting for first order'
      : won ? 'WINS this order · +' + ev.profit + ' pts profit'
      : entry.valid ? 'valid bid, beaten' : 'no valid bid — ' + esc(entry.why)) + '</div>' +
    '<div class="meters">' +
    '<div class="meter"><div class="k">Capacity left (leg)</div><div class="v">' + capacity + ' / 24</div>' +
    '<div class="bar"><i style="width:' + (capacity / 24 * 100) + '%"></i></div></div>' +
    '<div class="meter"><div class="k">Running score</div><div class="v">' + totals[botId] + '</div>' +
    '<div class="bar score"><i style="width:' + (totals[botId] / maxScore * 100) + '%"></i></div></div>' +
    '</div></div>';
}
function orderCard(ev) {
  if (!ev) {
    return '<div class="ordercard"><div class="k">Next</div><div class="big">30 orders</div>' +
      '<p>Press Play or Step forward.<br>Leg 2 replays the same orders<br>with seats swapped.</p></div>';
  }
  return '<div class="ordercard"><div class="k">Leg ' + (ev.leg + 1) + ' · Order ' +
    (ev.orderIndex + 1) + ' / 30</div>' +
    '<div class="big">' + ev.size + ' units</div>' +
    '<div class="row"><div>Ceiling<b>' + ev.ceiling + '</b></div>' +
    '<div>Cost (3/unit)<b>' + ev.cost + '</b></div>' +
    '<div>Profit if won<b>' + (ev.winner ? '+' + ev.profit : '—') + '</b></div></div>' +
    '<p style="margin:12px 0 0">Lowest valid bid wins.<br>Equal bids: <b>seat 0</b> (fixed priority).</p></div>';
}
function orderStrip(ev) {
  const leg = ev ? ev.leg : 0;
  const events = state.log.legs[leg].events;
  const revealedInLeg = Math.max(0, Math.min(30, state.cursor - leg * 30));
  return '<div class="strip">' + events.map((e, i) => {
    let cls = '';
    if (i < revealedInLeg) {
      cls = e.winner === state.log.bots[0].id ? 'a' : e.winner === state.log.bots[1].id ? 'b' : '';
    }
    if (ev && e.orderIndex === ev.orderIndex) cls += ' cur';
    return '<i class="' + cls + '">' + (i + 1) + '</i>';
  }).join('') + '</div>' +
  '<p class="sub" style="margin:5px 0 0;font-size:13px">Leg ' + (leg + 1) + ' order strip — ' +
  '<span class="pill blue">' + esc(botName(state.log.bots[0].id)) + '</span> ' +
  '<span class="pill red">' + esc(botName(state.log.bots[1].id)) + '</span> ' +
  'grey = nobody won. Capacity resets to 24 in leg 2.</p>';
}
function finalLine() {
  if (state.cursor < 60) return '';
  const [a, b] = state.log.bots;
  const text = state.log.winner === null
    ? 'Draw ' + state.log.totals[a.id] + '–' + state.log.totals[b.id]
    : botName(state.log.winner) + ' wins the duel ' +
      state.log.totals[a.id] + '–' + state.log.totals[b.id];
  return '<div class="reason"><b>Final result</b>' + esc(text) +
    ' over two legs (same orders, seats swapped).</div>';
}

function renderArena() {
  const ev = currentEvent();
  const totals = runningTotals(state.cursor);
  const leg = ev ? ev.leg : 0;
  const seat0 = state.log.legs[leg].seat0;
  const seat1 = state.log.legs[leg].seat1;
  $('#screen-arena').innerHTML =
    '<h1>Arena — live duel</h1>' +
    '<p class="sub">Sealed bids on 30 delivery orders, played twice with seats swapped. 24 capacity per leg, cost 3/unit, lowest valid bid wins.</p>' +
    duelControls('arena') +
    seedHashBanner(false, 'Same seed + same bots = identical log, every time. Hash covers the full 60-order log.') +
    '<div class="duelgrid">' +
    botPanel(seat0, 'Seat 0 · wins ties', ev, totals) +
    orderCard(ev) +
    botPanel(seat1, 'Seat 1', ev, totals) +
    '</div>' +
    (ev ? '<div class="reason"><b>Why this order went that way</b>' + esc(ev.reason) + '.</div>' : '') +
    finalLine() + transport('arena') + orderStrip(ev);
  bindDuelControls('arena');
  bindTransport('arena');
}

function renderReplay() {
  const ev = currentEvent();
  const totals = runningTotals(state.cursor);
  const events = flatEvents();
  const from = Math.max(0, Math.min(55, state.cursor - 2));
  const rows = events.slice(from, from + 5).map((e, i) => {
    const idx = from + i;
    const b0 = e.bids[0];
    const b1 = e.bids[1];
    return '<tr class="' + (idx === state.cursor - 1 ? 'cur' : '') + '">' +
      '<td class="num">L' + (e.leg + 1) + ' #' + (e.orderIndex + 1) + '</td>' +
      '<td class="num">' + e.size + 'u / ceil ' + e.ceiling + '</td>' +
      '<td>' + esc(botName(b0.bot)) + ' <b>' + bidText(b0) + '</b> · ' +
      esc(botName(b1.bot)) + ' <b>' + bidText(b1) + '</b></td>' +
      '<td>' + (e.winner ? '<span class="pill green">' + esc(botName(e.winner)) + ' +' + e.profit + '</span>'
        : '<span class="pill amber">nobody</span>') + '</td>' +
      '<td style="font-size:16px">' + esc(e.reason) + '</td></tr>';
  }).join('');
  $('#screen-replay').innerHTML =
    '<h1>Replay — step through the loss</h1>' +
    '<p class="sub">Open any finished duel from its seed and walk every order — each step explains why it was won or lost.</p>' +
    duelControls('replay') +
    seedHashBanner(true, 'Replay identity: seed + log hash. Re-running this seed with these bots must reproduce this hash.') +
    (ev
      ? '<div class="reason" style="font-size:18px"><b>Leg ' + (ev.leg + 1) + ' · Order ' +
        (ev.orderIndex + 1) + ' of 30 — why</b>' + esc(ev.reason) +
        '. Capacity after: ' + esc(botName(state.log.bots[0].id)) + ' ' +
        ev.capacityAfter[state.log.bots[0].id] + ', ' + esc(botName(state.log.bots[1].id)) +
        ' ' + ev.capacityAfter[state.log.bots[1].id] +
        '. Running score ' + totals[state.log.bots[0].id] + '–' + totals[state.log.bots[1].id] + '.</div>'
      : '<div class="reason"><b>Ready</b>Step forward to walk the duel order by order.</div>') +
    transport('replay') +
    '<table style="margin-top:12px"><tr><th>Order</th><th>Size / ceiling</th><th>Sealed bids revealed</th>' +
    '<th>Winner</th><th>Why</th></tr>' + rows + '</table>' + finalLine();
  bindDuelControls('replay', () => { state.cursor = 1; });
  bindTransport('replay');
}

function renderLeaderboard() {
  const board = runLeaderboard(BUILTIN_BOTS, state.seed);
  const rows = board.table.map((row, i) =>
    '<tr class="' + (i === 0 ? 'rank1' : '') + '"><td class="num">' + (i + 1) + '</td>' +
    '<td><b>' + esc(row.name) + '</b><div style="color:var(--muted);font-size:14px">' +
    esc(botTagline(row.id)) + '</div></td>' +
    '<td class="num">' + row.played + '</td><td class="num">' + row.wins + '</td>' +
    '<td class="num">' + row.draws + '</td><td class="num">' + row.losses + '</td>' +
    '<td class="num" style="font-size:26px">' + row.leaguePoints + '</td>' +
    '<td class="num">' + row.averageScore.toFixed(1) + '</td></tr>').join('');
  $('#screen-leaderboard').innerHTML =
    '<h1>Leaderboard — round-robin</h1>' +
    '<p class="sub">Every built-in bot plays every other bot in <b>both seat orders</b> ' +
    '(' + board.duels.length + ' duels, each two legs of 30 orders, seeds derived from ' +
    '<b>' + esc(state.seed) + '</b>). League points: 3 per win, 1 per draw.</p>' +
    '<table><tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">W</th>' +
    '<th class="num">D</th><th class="num">L</th><th class="num">League pts</th>' +
    '<th class="num">Avg score</th></tr>' + rows + '</table>' +
    '<div class="devstrip">Deterministic fixture: same base seed, same table. ' +
    'Change the seed in Arena and this league replays on the new fixture.</div>';
}

function renderCompare() {
  const botX = botById(state.compareX);
  const botY = botById(state.compareY);
  const opponents = BUILTIN_BOTS.filter((b) => b.id !== botX.id && b.id !== botY.id).slice(0, 3);
  const seeds = [state.seed, state.seed + '-b', state.seed + '-c'];
  const cmp = compareBotVersions(botX, botY, opponents, seeds);
  const rows = cmp.rows.map((r) =>
    '<tr><td><b>' + esc(r.opponentName) + '</b><div style="color:var(--muted);font-size:13px;font-family:var(--mono)">seed ' +
    esc(r.seed) + '</div></td>' +
    '<td class="num">' + r.scoreX + ' <span style="color:var(--muted)">vs ' + r.oppVsX + '</span></td>' +
    '<td class="num">' + r.scoreY + ' <span style="color:var(--muted)">vs ' + r.oppVsY + '</span></td>' +
    '<td class="num" style="color:' + (r.diff >= 0 ? 'var(--green)' : 'var(--red)') + '">' +
    (r.diff >= 0 ? '+' : '') + r.diff + '</td></tr>').join('');
  const changed = cmp.changedOrders.slice(0, 5).map((c) =>
    '<tr><td>' + esc(c.opponent) + '</td><td class="num">L' + c.leg + ' #' + c.order + '</td>' +
    '<td class="num">' + c.size + 'u / ' + c.ceiling + '</td>' +
    '<td>' + esc(botX.name) + ': ' + esc(c.x) + '</td>' +
    '<td>' + esc(botY.name) + ': ' + esc(c.y) + '</td></tr>').join('');
  $('#screen-compare').innerHTML =
    '<h1>Version comparison</h1>' +
    '<p class="sub">Two versions of your bot, the <b>same three opponents</b>, the <b>same seeds</b>. ' +
    'Only the bot changes — every changed order is listed.</p>' +
    '<div class="controls"><label>Version X<select id="cmp-x">' + botOptions(state.compareX) + '</select></label>' +
    '<label>Version Y<select id="cmp-y">' + botOptions(state.compareY) + '</select></label>' +
    '<label>Base seed<input type="text" id="cmp-seed" value="' + esc(state.seed) + '"></label>' +
    '<button class="btn" id="cmp-run">Compare</button></div>' +
    '<div class="bigdiff">' +
    '<div class="card"><div class="v">' + cmp.totalX + '</div><div class="k">' + esc(botX.name) + ' total</div></div>' +
    '<div class="card"><div class="v" style="color:' + (cmp.diff >= 0 ? 'var(--green)' : 'var(--red)') + '">' +
    (cmp.diff >= 0 ? '+' : '') + cmp.diff + '</div><div class="k">Difference (Y − X)</div></div>' +
    '<div class="card"><div class="v">' + cmp.totalY + '</div><div class="k">' + esc(botY.name) + ' total</div></div></div>' +
    '<div class="cols"><table><tr><th>Opponent (same seeds)</th><th class="num">' + esc(botX.name) +
    '</th><th class="num">' + esc(botY.name) + '</th><th class="num">Diff</th></tr>' + rows + '</table>' +
    '<div><table class="changed"><tr><th colspan="5">Orders where the result changed (' +
    cmp.changedOrders.length + ' of 180)</th></tr>' +
    (changed || '<tr><td>No order changed outcome.</td></tr>') + '</table></div></div>' +
    '<div class="devstrip">Developer: a bot is <code>bid(visibleState) -&gt; integer | null</code>. ' +
    'Export / import the full duel log as JSON on the Developer page.</div>';
  $('#cmp-run').addEventListener('click', () => {
    state.compareX = $('#cmp-x').value;
    state.compareY = $('#cmp-y').value;
    state.seed = $('#cmp-seed').value.trim() || '1';
    newDuel();
    renderAll();
  });
}

function renderDeveloper() {
  const sample = [
    '// A bot is a JavaScript function: visible state in, bid out.',
    'function myBotBid(state) {',
    '  // state = { seed, leg, seat, orderIndex, ordersLeft,',
    '  //           order: { size, ceiling, cost },',
    '  //           ownCapacity, ownScore }',
    '  const { order, ownCapacity, ordersLeft } = state;',
    '  if (ownCapacity < order.size) return null;      // pass',
    '  if (ordersLeft <= 3) return order.cost + 1;     // spend down',
    '  return Math.min(order.ceiling, order.cost + 3); // margin bid',
    '}',
    '',
    '// Register it and it joins Arena, Replay, Leaderboard, Compare:',
    "registerBot({ id: 'my-bot', name: 'My Bot',",
    "              tagline: 'cost + 3, spends down late', bid: myBotBid });",
    '',
    '// Valid bid: integer, above cost (3/unit), at or below the',
    '// ceiling, with enough capacity left. Lowest valid bid wins;',
    '// equal bids go to seat 0. Return null to pass.',
  ].join('\n');
  $('#screen-developer').innerHTML =
    '<h1>Developer</h1>' +
    '<p class="sub">Write a bot as one function, register it in <b>src/bots.js</b>, ' +
    'and export or import a full duel log as JSON. Import verifies the log hash before opening it in Replay.</p>' +
    '<div class="cols"><pre>' + esc(sample) + '</pre>' +
    '<div class="card"><b style="font-size:19px">Duel log JSON</b>' +
    '<p class="sub" style="margin:6px 0 10px">Current duel: seed <b>' + esc(state.log.seed) +
    '</b>, hash <b>#' + state.log.hash.slice(0, 12) + '</b> (' +
    esc(botName(state.log.bots[0].id)) + ' vs ' + esc(botName(state.log.bots[1].id)) + ').</p>' +
    '<textarea id="dev-json" spellcheck="false" placeholder="Export fills this box; paste a log here to import it."></textarea>' +
    '<div class="transport"><button class="btn" id="dev-export">Export log</button>' +
    '<button class="btn ghost" id="dev-download">Download .json</button>' +
    '<button class="btn ghost" id="dev-import">Import &amp; open replay</button></div>' +
    '<div class="msg" id="dev-msg"></div></div></div>';
  $('#dev-export').addEventListener('click', () => {
    $('#dev-json').value = exportDuelLogJson(state.log);
    $('#dev-msg').className = 'msg ok';
    $('#dev-msg').textContent = 'Exported ' + state.log.legs.length +
      ' legs x 30 orders. Hash #' + state.log.hash.slice(0, 12) + '.';
  });
  $('#dev-download').addEventListener('click', () => {
    const blob = new Blob([exportDuelLogJson(state.log)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'botarena-duel-' + state.log.seed + '-' + state.log.hash.slice(0, 8) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('#dev-import').addEventListener('click', () => {
    try {
      const log = importDuelLogJson($('#dev-json').value);
      state.log = log;
      state.seed = log.seed;
      state.cursor = 1;
      showScreen('replay');
    } catch (err) {
      $('#dev-msg').className = 'msg err';
      $('#dev-msg').textContent = 'Import refused: ' + err.message;
    }
  });
}

function renderAll() {
  renderArena();
  renderReplay();
  renderLeaderboard();
  renderCompare();
  renderDeveloper();
}
function showScreen(name) {
  state.screen = name;
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) =>
    s.classList.toggle('on', s.id === 'screen-' + name));
  renderAll();
}
document.querySelectorAll('#tabs button').forEach((b) =>
  b.addEventListener('click', () => showScreen(b.dataset.screen)));
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === 'ArrowRight') { stopPlay(); setCursor(state.cursor + 1); }
  if (e.key === 'ArrowLeft') { stopPlay(); setCursor(state.cursor - 1); }
  if (e.key === ' ') { e.preventDefault(); state.playing ? stopPlayAndRender() : startPlay(); }
});

// Screenshot poses (?shot=1..4) and shareable seeds (?seed=...).
const params = new URLSearchParams(window.__SHOT_PARAMS || location.search);
if (params.get('seed')) state.seed = params.get('seed');
newDuel();
const shot = params.get('shot');
if (shot === '1') { state.cursor = 38; showScreen('arena'); }
else if (shot === '2') { state.cursor = 18; showScreen('replay'); }
else if (shot === '3') showScreen('leaderboard');
else if (shot === '4') showScreen('compare');
else if (shot === '5') showScreen('developer');
else renderAll();
