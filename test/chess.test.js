var assert = require('assert');
var Chess = require('../public/js/chess.js');
var cases = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]]
];
cases.forEach(function (c) {
  c[1].forEach(function (exp, i) {
    assert.strictEqual(Chess.perft(c[0], i + 1), exp, c[0] + ' depth ' + (i + 1));
  });
});
var g = new Chess.Game();
['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'].forEach(function (m) { assert(g.move(m.slice(0, 2), m.slice(2, 4)), m); });
assert.strictEqual(g.history[g.history.length - 1].san, 'Qxf7#');
assert.strictEqual(g.status().result, '1-0');
assert.strictEqual(g.status().reason, 'checkmate');
console.log(g.pgn());
g = new Chess.Game('r3k2r/1P6/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1');
assert(g.move('e5', 'd6') && g.history[0].ep && g.history[0].san === 'exd6');
assert(g.move('e8', 'g8') && g.history[1].san === 'O-O');
assert(g.move('b7', 'a8', 'n') && g.history[2].san === 'bxa8=N');
assert.strictEqual(new Chess.Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status().reason, 'stalemate');
assert.strictEqual(new Chess.Game('8/8/8/4k3/8/8/2K5/8 w - - 0 1').status().reason, 'insufficient');
g = new Chess.Game();
'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' ').forEach(function (m) { g.move(m.slice(0, 2), m.slice(2, 4)); });
assert.strictEqual(g.status().reason, 'repetition');
g.undo(); assert(!g.status().over);
var r = Chess.replay(Chess.START, g.history);
assert.strictEqual(r.fen(), g.fen());

// Matériel : position de départ équilibrée (39 points chacun), puis après une prise
var start = new Chess.Game();
var m0 = Chess.material(start.board());
assert.strictEqual(m0.w, 39); assert.strictEqual(m0.b, 39); assert.strictEqual(m0.diff, 0);
g = new Chess.Game();
['e2e4', 'd7d5', 'e4d5'].forEach(function (m) { g.move(m.slice(0, 2), m.slice(2, 4)); });
var m1 = Chess.material(g.board());
assert.strictEqual(m1.w, 39); assert.strictEqual(m1.b, 38); assert.strictEqual(m1.diff, 1);

// Échecs aléatoires Fischer (Chess960)
// Perft de référence (suite de positions 960 de Scharnagl, valeurs vérifiées avec chessops de Lichess).
assert.strictEqual(Chess.perft('bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', 3), 12189);
assert.strictEqual(Chess.perft('2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', 3), 18002);
// La position n° 518 est la position classique ; les 960 positions sont toutes distinctes et conformes.
assert.strictEqual(Chess.start960(518, 518), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
var seen960 = {};
for (var n = 0; n < 960; n++) {
  var f = Chess.start960(n, 959 - n), back = f.split('/')[7].split(' ')[0];
  assert(!seen960[back], 'position 960 en double : ' + n); seen960[back] = 1;
  assert.strictEqual(f.split('/')[0].toUpperCase(), Chess.start960(959 - n, 0).split('/')[7].split(' ')[0], 'rangée noire indépendante : ' + n);
  var bs = [back.indexOf('B'), back.lastIndexOf('B')];
  assert((bs[0] + bs[1]) % 2 === 1, 'fous de même couleur : ' + n);
  var k = back.indexOf('K');
  assert(back.indexOf('R') < k && back.lastIndexOf('R') > k, 'roi hors des tours : ' + n);
  assert(new Chess.Game(f).legalMoves().length >= 18, 'trop peu de coups : ' + n);
}
// Une FEN classique reste classique (KQkq), une FEN 960 garde sa notation.
assert(!new Chess.Game().chess960 && new Chess.Game().fen().split(' ')[2] === 'KQkq');
assert(Chess.is960('rk5r/8/8/8/8/8/8/RK5R w HAha - 0 1') && !Chess.is960(Chess.START));
// Placements différents par camp, et pas de roque dans les parties Fischer de l'appli.
var asym = Chess.start960(0, 959);   // Blancs : BBQNNRKR, Noirs : RKRNNQBB
assert.strictEqual(asym, 'rkrnnqbb/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w - - 0 1');
var nc = new Chess.Game(Chess.start960(518, 518));
['g1f3', 'g8f6', 'e2e4', 'e7e5', 'f1c4', 'f8c5'].forEach(function (m) { assert(nc.move(m.slice(0, 2), m.slice(2, 4)), m); });
assert(!nc.move('e1', 'g1') && !nc.move('e1', 'h1'), 'aucun roque en Fischer');
var differents = 0;
for (var tq = 0; tq < 50; tq++) { var ff = Chess.start960().split('/'); if (ff[0].toUpperCase() !== ff[7].split(' ')[0]) differents++; }
assert(differents > 40, 'tirages indépendants pour les deux camps');
// Roque 960 : roi b1, tour a1 (grand roque) et tour h1 (petit roque) -> roi en c1/g1, tour en d1/f1.
var g960 = new Chess.Game('rk5r/pppppppp/8/8/8/8/PPPPPPPP/RK5R w HAha - 0 1');
var oo = g960.move('b1', 'h1');   // roi sur sa tour (convention UCI 960)
assert(oo && oo.san === 'O-O' && g960.board()[Chess.sqIndex('g1')] === 'wK' && g960.board()[Chess.sqIndex('f1')] === 'wR');
assert.strictEqual(g960.fen().split(' ')[2], 'ha');
var ooo = g960.move('b8', 'c8');  // c8 est aussi une case d'arrivée de roque, mais b8c8 est d'abord un coup de roi normal
assert(ooo && ooo.san === 'Kc8' && !ooo.castle, 'b8c8 reste un coup de roi normal');
// Le roi déjà sur sa case d'arrivée : roque avec seulement la tour qui bouge.
var g2 = new Chess.Game('1r4kr/8/8/8/8/8/8/1R4KR w HBhb - 0 1');
var c2 = g2.move('g1', 'h1');
assert(c2 && c2.san === 'O-O' && g2.board()[Chess.sqIndex('g1')] === 'wK' && g2.board()[Chess.sqIndex('f1')] === 'wR');
assert.strictEqual(g2.move('g8', 'c8'), null);   // le roi traverserait f8, attaquée par la tour f1
var g3 = new Chess.Game('1r4kr/8/8/8/8/8/8/1R4KR b HBhb - 0 1');
var c4 = g3.move('g8', 'c8');     // grand roque désigné par la case d'arrivée du roi
assert(c4 && c4.san === 'O-O-O' && g3.board()[Chess.sqIndex('c8')] === 'bK' && g3.board()[Chess.sqIndex('d8')] === 'bR');
// Rejouer une partie 960 depuis sa FEN de départ donne la même position ; le PGN porte la variante.
var rg = Chess.replay(g2.startFen, g2.history);
assert.strictEqual(rg.fen(), g2.fen());
assert(/\[Variant "Chess960"\]/.test(g2.pgn()) && /\[FEN "1r4kr/.test(g2.pgn()));
// 960 officiel : même placement des deux camps, droits de roque par colonne de tour, roque jouable.
assert.strictEqual(Chess.start960Official(518), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w HAha - 0 1');
for (var no = 0; no < 960; no += 97) {
  var ofen = Chess.start960Official(no), orows = ofen.split('/');
  assert.strictEqual(orows[0], orows[7].split(' ')[0].toLowerCase(), 'miroir 960 officiel n° ' + no);
  var og = new Chess.Game(ofen);
  assert(og.chess960, 'droits 960 reconnus n° ' + no);
  assert(og.legalMoves().length >= 18, 'coups au départ 960 officiel n° ' + no);
}
assert(!/Variant/.test(new Chess.Game().pgn()));
// Classique : un moteur peut annoncer le roque « roi sur tour » (e1h1), accepté aussi.
var gs = new Chess.Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
assert(gs.move('e1', 'h1').san === 'O-O' && gs.board()[Chess.sqIndex('g1')] === 'wK');

// Éditeur de position : plateau -> FEN, et validation
(function () {
  var b = Chess.parseFen(Chess.START).board.slice();
  assert.strictEqual(Chess.boardToFen(b, 'w'), Chess.START);
  b[Chess.sqIndex('h1')] = null;
  assert.strictEqual(Chess.boardToFen(b, 'b').split(' ').slice(1, 3).join(' '), 'b Qkq');
  assert.strictEqual(Chess.setupError(Chess.parseFen(Chess.START).board, 'w'), null);
  var e = []; for (var i = 0; i < 64; i++) e.push(null);
  assert(/roi/.test(Chess.setupError(e, 'w')));
  e[Chess.sqIndex('e1')] = 'wK'; e[Chess.sqIndex('e8')] = 'bK';
  assert.strictEqual(Chess.setupError(e, 'w'), null);
  e[Chess.sqIndex('a8')] = 'wP';
  assert(/pion/.test(Chess.setupError(e, 'w')));
  e[Chess.sqIndex('a8')] = null; e[Chess.sqIndex('e4')] = 'wR';
  assert(/échec/.test(Chess.setupError(e, 'w')));          // Noirs en échec mais trait aux Blancs
  assert.strictEqual(Chess.setupError(e, 'b'), null);
  var pat = []; for (i = 0; i < 64; i++) pat.push(null);
  pat[Chess.sqIndex('a8')] = 'bK'; pat[Chess.sqIndex('b6')] = 'wQ'; pat[Chess.sqIndex('h1')] = 'wK';
  assert(/aucun coup/.test(Chess.setupError(pat, 'b')));
})();

// Variantes à victoire spéciale : Horde, Sprint des rois (racing), Roi au centre (koth)
(function () {
  function count(g, piece) { var n = 0; g.board().forEach(function (p) { if (p === piece) n++; }); return n; }
  // Horde : 36 pions blancs sans roi, armée noire complète au trait aux Blancs.
  var h = new Chess.Game(null, 'horde');
  assert.strictEqual(h.startFen, Chess.HORDE_START);
  assert.strictEqual(count(h, 'wP'), 36); assert.strictEqual(count(h, 'wK'), 0); assert.strictEqual(count(h, 'bK'), 1);
  assert.strictEqual(h.turn(), 'w'); assert(h.legalMoves().length > 0);
  assert(!h.inCheck());
  // Les Noirs gagnent en capturant le dernier pion blanc.
  var hg = new Chess.Game('8/8/8/8/8/8/k7/P7 b - - 0 1', 'horde');
  assert(hg.move('a2', 'a1'));
  assert.deepStrictEqual([hg.status().over, hg.status().winner, hg.status().reason], [true, 'b', 'horde']);
  // Les Blancs gagnent par mat du roi noir (a8 pris en étau par les pions).
  var hm = new Chess.Game('k7/PP6/PP6/8/8/8/8/8 b - - 0 1', 'horde');
  assert.deepStrictEqual([hm.status().over, hm.status().winner, hm.status().reason], [true, 'w', 'checkmate']);
  // Promotion d'un pion de la Horde en rangée 8.
  var hp = new Chess.Game('7k/P7/8/8/8/8/8/8 w - - 0 1', 'horde');
  assert(hp.move('a7', 'a8', 'q') && hp.board()[Chess.sqIndex('a8')] === 'wQ');
  // Sans variante, un FEN sans roi blanc reste invalide.
  assert.throws(function () { new Chess.Game('8/8/8/8/8/8/k7/P7 b - - 0 1'); });
  // Rejouer avec la variante explicite (records, en ligne).
  var hr = Chess.replay(Chess.HORDE_START, [{ from: 'b5', to: 'b6' }], 'horde');
  assert(hr && hr.history.length === 1);
  // Une FEN de Horde se relit avec la variante (revue d’une partie enregistrée) — sans elle, « FEN invalide »
  // et l’échiquier de revue reste vide.
  assert.strictEqual(Chess.parseFen(Chess.HORDE_START, 'horde').board.filter(function (p) { return p === 'wP'; }).length, 36);
  assert.throws(function () { Chess.parseFen(Chess.HORDE_START); });

  // Sprint des rois : rois en h2/a2 au départ, coups donnant échec interdits, roi incapturable.
  var r = new Chess.Game(null, 'racing');
  assert.strictEqual(r.startFen, Chess.RACING_START);
  assert.strictEqual(Chess.sqName(r.kingSquare('w')), 'h2'); assert.strictEqual(Chess.sqName(r.kingSquare('b')), 'a2');
  assert.strictEqual(Chess.perft(Chess.RACING_START, 1, 'racing'), 21);
  var rc = new Chess.Game('8/4k3/8/8/8/8/4R3/4K3 w - - 0 1', 'racing');
  assert.strictEqual(rc.move('e2', 'e7'), null);          // capture du roi (et coup donnant échec) interdit
  assert(rc.move('e2', 'b2'));                            // en b2, elle n’attaque plus le roi noir : légal
  var rk = new Chess.Game('8/4k3/4Q3/8/8/8/8/4K3 w - - 0 1', 'racing');
  assert.strictEqual(rk.move('e6', 'e7'), null);          // capture du roi adverse interdite
  // Arrivée du roi blanc en 8e rangée, sans réponse possible du roi noir (trop loin de la 8e rangée).
  var rw = new Chess.Game('8/4K3/8/8/8/8/3pkp2/3ppp2 w - - 0 1', 'racing');
  assert(rw.move('e7', 'e8'));
  assert.deepStrictEqual([rw.status().over, rw.status().winner, rw.status().reason], [true, 'w', 'racing']);
  // Même arrivée pour le roi noir : c’est bien la 8e rangée son but aussi (pas la 1re).
  var rb = new Chess.Game('8/4k3/8/8/8/8/4K3/8 b - - 0 1', 'racing');
  assert(rb.move('e7', 'e8'));
  assert.deepStrictEqual([rb.status().over, rb.status().winner, rb.status().reason], [true, 'b', 'racing']);
  // Un roi qui recule vers sa rangée de départ ne gagne pas (cas de la capture d’écran : roi noir en a1).
  var rn2 = new Chess.Game('8/8/8/8/8/8/8/k5K1 b - - 0 1', 'racing');
  assert.strictEqual(rn2.status().over, false);
  // Même arrivée blanche, mais le roi noir peut encore atteindre la 8e rangée : la partie continue, puis nulle si les deux y sont.
  var rd = new Chess.Game('8/4K1k1/8/8/8/8/8/8 w - - 0 1', 'racing');
  assert(rd.move('e7', 'e8'));
  assert.strictEqual(rd.status().over, false);
  assert(rd.move('g7', 'g8'));
  assert.deepStrictEqual([rd.status().over, rd.status().winner, rd.status().reason], [true, null, 'racing']);
  // Pas de roque : les droits éventuels d’un FEN sont ignorés en Sprint.
  var rn = new Chess.Game('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'racing');
  assert.strictEqual(rn.fen().split(' ')[2], '-');

  // Roi au centre : le premier roi au centre gagne (mat aussi, testé par les classiques ci-dessus).
  var k = new Chess.Game('4k3/8/8/8/8/4K3/8/8 w - - 0 1', 'koth');
  assert(k.move('e3', 'e4'));
  assert.deepStrictEqual([k.status().over, k.status().winner, k.status().reason], [true, 'w', 'hill']);
  var kb = new Chess.Game('8/8/8/8/8/4k3/8/4K3 b - - 0 1', 'koth');
  assert(kb.move('e3', 'd4'));
  assert.deepStrictEqual([kb.status().winner, kb.status().reason], ['b', 'hill']);
  // En classique, le même Ke4 ne termine pas la partie.
  var kc = new Chess.Game('4k3/p7/8/8/8/4K3/P7/8 w - - 0 1');
  assert(kc.move('e3', 'e4') && !kc.status().over);
  // PGN : étiquette de variante.
  assert(/\[Variant "Horde"\]/.test(new Chess.Game(null, 'horde').pgn()));
  assert(/\[Variant "Racing Kings"\]/.test(new Chess.Game(null, 'racing').pgn()));
  assert(/\[Variant "King of the Hill"\]/.test(new Chess.Game(null, 'koth').pgn()));

  // Capture de territoire : cases occupées au départ aux deux camps, parcours complet peint aux couleurs du camp qui joue.
  var tg = new Chess.Game(null, 'territory');
  assert.deepStrictEqual([tg.territoryCounts().w, tg.territoryCounts().b, tg.territoryCounts().none], [16, 16, 32]);
  // Tour de a1 en a8 : toute la colonne a passe blanche, tour noire en a8 capturée au bout du parcours.
  var tr = new Chess.Game('r3k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'territory');
  assert.deepStrictEqual([tr.territoryCounts().w, tr.territoryCounts().b], [2, 2]);
  assert(tr.move('a1', 'a8'));
  assert.strictEqual(tr.territory()[Chess.sqIndex('a4')], 'w');
  assert.strictEqual(tr.territory()[Chess.sqIndex('a8')], 'w');
  assert.deepStrictEqual([tr.territoryCounts().w, tr.territoryCounts().b], [9, 1]);   // colonne a (8) + roi e1 ; seul le roi noir e8 reste noir
  // Cavalier : seule l’arrivée est peinte, pas la case sautée.
  var tn = new Chess.Game('4k3/8/8/8/8/8/8/1N2K3 w - - 0 1', 'territory');
  assert(tn.move('b1', 'c3'));
  assert.strictEqual(tn.territory()[Chess.sqIndex('c3')], 'w');
  assert.strictEqual(tn.territory()[Chess.sqIndex('b2')], null);
  // Pat : le territoire départage (les Blancs ont plus de cases).
  var ts = new Chess.Game('k7/8/1Q6/8/8/8/8/K7 b - - 0 1', 'territory');
  assert.deepStrictEqual([ts.status().over, ts.status().winner, ts.status().reason], [true, 'w', 'territory']);
  // Mat : même le roi maté peut gagner au territoire s’il a plus de cases.
  var tm = new Chess.Game('k7/1Qpppppp/8/8/8/8/8/KR6 b - - 0 1', 'territory');
  assert.deepStrictEqual([tm.status().over, tm.status().winner, tm.status().reason, tm.status().result], [true, 'b', 'territory', '0-1']);
  // Égalité de territoire au mat (7 cases chacun) : nulle.
  var te = new Chess.Game('k7/1Qpppppp/8/8/8/7P/P5PP/KR6 b - - 0 1', 'territory');
  assert.deepStrictEqual([te.territoryCounts().w, te.territoryCounts().b], [7, 7]);
  assert.deepStrictEqual([te.status().over, te.status().winner, te.status().reason, te.status().result], [true, null, 'territory', '1/2-1/2']);
  assert(/\[Variant "Capture de territoire"\]/.test(new Chess.Game(null, 'territory').pgn()));
})();

console.log('OK');
