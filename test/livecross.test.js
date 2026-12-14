// L'appli (public/js/livedata.js) et le relais (relais/lib/live.js) doivent parler exactement le même format :
// chaque corps construit par l'appli à partir de vraies parties doit être accepté et conservé par le serveur.
var assert = require('assert');
var Chess = require('../public/js/chess.js');
var MultiChess = require('../public/js/multichess.js');
var client = require('../public/js/livedata.js');
var server = require('../relais/lib/live.js');

assert.deepStrictEqual(client.MODES.slice().sort(), server.MODES.slice().sort());
assert.deepStrictEqual(client.REASONS.slice().sort(), server.REASONS.slice().sort());
assert.strictEqual(client.MAX_MOVES, server.MAX_MOVES);

function accepted(body, label) {
  var r = server.parse(JSON.parse(JSON.stringify(body)));
  assert.ok(!r.error, label + ' refusé : ' + r.error);
  return r;
}

// Partie à deux classique jusqu'au mat du berger, avec pendule
var g = new Chess.Game();
[['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6'], ['h5', 'f7']].forEach(function (m) { assert.ok(g.move(m[0], m[1])); });
var st = g.status();
var body = client.buildTwo({ gid: client.newGid(), mode: 'local', variant: 'classic', startFen: g.startFen, history: g.history,
  tc: { base: 600000, inc: 2000 }, result: { reason: st.reason, winner: st.winner } });
var r = accepted(body, 'mat du berger');
assert.deepStrictEqual(r.game.mv, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
assert.strictEqual(r.game.end.r, 'checkmate');

// Promotion + Fischer 960 + partie quittée, en ligne
var fen = '7k/P7/8/8/8/8/8/K7 w - - 0 1';
var g2 = new Chess.Game(fen);
assert.ok(g2.move('a7', 'a8', 'q'));
accepted(client.buildTwo({ gid: client.newGid(), mode: 'online', variant: 'classic', startFen: fen, history: g2.history, quit: true }), 'promotion');
var f960 = Chess.start960();
var g3 = new Chess.Game(f960);
var r3 = accepted(client.buildTwo({ gid: client.newGid(), mode: 'ai', variant: '960', startFen: f960, history: g3.history }), '960');
assert.strictEqual(r3.game.sf, f960);

// Parties à plusieurs : coups, abandon, fin, équipes
['yalta', 'cross4'].forEach(function (v) {
  var mg = new MultiChess.Game(v, { teams: v === 'cross4' });
  var moves = 0, guard = 0;
  while (moves < 6 && guard++ < 2000) {
    var c = Math.floor(Math.random() * mg.board.length), p = mg.board[c];
    if (!p || p.c !== mg.turn) continue;
    var t = mg.targets(c);
    if (t && t.length) { assert.ok(mg.move(c, t[0].to, t[0].promo ? 'q' : null)); moves++; }
  }
  mg.resign(mg.turn);
  var rb = accepted(client.buildMulti({ gid: client.newGid(), mode: 'online', variant: v, teams: v === 'cross4', history: mg.history,
    over: mg.over, winners: mg.winners || [] }), v);
  assert.strictEqual(rb.game.mv.length, mg.history.length, v + ' : tous les coups gardés');
  assert.ok(/^r\d$/.test(rb.game.mv[rb.game.mv.length - 1]), v + ' : abandon');
});

// Retrait du direct
assert.ok(server.parse(client.buildStop(client.newGid())).stop);

// Course de problèmes : corps construit depuis une vraie salle, accepté et conservé tel quel
(function () {
  var RaceRoom = require('../public/js/raceroom.js');
  var t = 1000, last = null;
  var room = new RaceRoom({ code: 'AAAAA', now: function () { return t; }, send: function (c, m) { if (m.t === 'state' && c === 'A') last = m.state; },
    settings: { cats: ['Mat en 2', 'Apprentissage de mat'], diffs: ['difficile'], duration: 300 }, pool: ['a', 'b'] });
  for (var i = 0; i < RaceRoom.MAX_PLAYERS; i++) room.hello(i ? 'P' + i : 'A', { name: 'J' + i, role: 'player', share: true });
  ['lobby', 'countdown', 'run', 'over'].forEach(function (ph) {
    if (ph === 'countdown') room.handle('A', { t: 'start' });
    if (ph === 'run') { t += RaceRoom.COUNTDOWN + 10; room.handle('A', { t: 'answer', r: 1, i: 0, ok: true }); }
    if (ph === 'over') { t += 400000; room.handle('A', { t: 'tick' }); }
    assert.strictEqual(last.phase, ph);
    var body = client.buildRace({ gid: last.gid, state: last });
    var rr = accepted(body, 'course ' + ph);
    assert.deepStrictEqual(rr.game.rc, body.rc, ph);
    assert.strictEqual(!!rr.game.end, ph === 'over');
  });
  assert.deepStrictEqual(client.RACE_DURATIONS, server.RACE_DURATIONS);
  assert.deepStrictEqual(client.RACE_DIFFS, server.RACE_DIFFS);
  assert.deepStrictEqual(client.RACE_PHASES, server.RACE_PHASES);
  assert.deepStrictEqual(RaceRoom.DURATIONS, server.RACE_DURATIONS);
  ['RACE_MAX_PLAYERS', 'RACE_MAX_CATS', 'RACE_CAT_LEN', 'RACE_MAX_N', 'RACE_MAX_LEFT'].forEach(function (k) { assert.strictEqual(client[k], server[k], k); });
  assert.ok(RaceRoom.MAX_PLAYERS <= server.RACE_MAX_PLAYERS);
})();

console.log('livecross OK');
