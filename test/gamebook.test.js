// Base de parties de l'IA imitation : comptage des coups par position depuis les enregistrements,
// tirage pondéré 90 % base / 10 % moteur, repli si la position est inconnue ou illégale ici.
var assert = require('assert');
var Chess = require('../public/js/chess.js');
var Book = require('../public/js/gamebook.js');

function mv(s) { return { from: s.slice(0, 2), to: s.slice(2, 4), promo: s.slice(4) || null }; }
function rec(moves, extra) {
  var r = { startFen: Chess.START, moves: moves.map(mv), variant: null, partial: false };
  if (extra) for (var k in extra) r[k] = extra[k];
  return r;
}
// Deux parties : 1. e4 e5 2. Nf3 Nc6 et 1. e4 e6 2. Nf3 d5 — e4 joué deux fois au départ.
var book = Book.build([
  rec(['e2e4', 'e7e5', 'g1f3', 'b8c6']),
  rec(['e2e4', 'e7e6', 'g1f3', 'd7d5'])
]);
assert.strictEqual(book.games, 2);
var startKey = Book.keyOfFen(Chess.START);
assert.strictEqual(book.byVariant.classic[startKey].e2e4, 2);
// Après 1. e4 : e5 et e6 une fois chacun.
var afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';
assert.strictEqual(book.byVariant.classic[afterE4].e7e5, 1);
assert.strictEqual(book.byVariant.classic[afterE4].e7e6, 1);

// Tirage : rand séquentiel contrôlé (premier appel = part moteur/base, second = position dans la distribution).
function seq(vals) { var i = 0; return function () { return vals[Math.min(i++, vals.length - 1)]; }; }
var legalAfterE4 = ['e7e5', 'e7e6', 'g8f6'];
assert.deepStrictEqual(Book.pick(book, 'classic', afterE4 + ' 0 1', legalAfterE4, seq([0.05])), { source: 'engine' });          // < 0,10 : moteur
assert.deepStrictEqual(Book.pick(book, 'classic', afterE4 + ' 0 1', legalAfterE4, seq([0.5, 0.1])), { source: 'book', uci: 'e7e5' });
assert.deepStrictEqual(Book.pick(book, 'classic', afterE4 + ' 0 1', legalAfterE4, seq([0.5, 0.9])), { source: 'book', uci: 'e7e6' });
// Position inconnue de la base, ou coup de la base devenu illégal : repli moteur.
assert.strictEqual(Book.pick(book, 'classic', '8/8/8/8/8/8/8/K6k w - - 0 1', ['a1a2'], seq([0.5, 0.5])).source, 'engine');
assert.strictEqual(Book.pick(book, 'classic', afterE4 + ' 0 1', ['g8f6'], seq([0.5, 0.5])).source, 'engine');

// Pondération par les fréquences : à la position initiale, a2a3 absent, e2e4 compte double face à d2d4 (1 fois).
var book2 = Book.build([rec(['e2e4']), rec(['e2e4']), rec(['d2d4'])]);
var cell = book2.byVariant.classic[startKey];
assert.strictEqual(cell.e2e4, 2); assert.strictEqual(cell.d2d4, 1);
assert.strictEqual(Book.pick(book2, 'classic', Chess.START, ['d2d4', 'e2e4'], seq([0.5, 0.5])).uci, 'e2e4');   // x=1.5/3 -> deuxième coup trié
assert.strictEqual(Book.pick(book2, 'classic', Chess.START, ['d2d4', 'e2e4'], seq([0.5, 0.1])).uci, 'd2d4');

// Variantes séparées : une partie de Horde ne sert pas en classique, et inversement.
var hordeRec = { startFen: Chess.HORDE_START, moves: [mv('b5b6')], variant: 'horde', partial: false };
var book3 = Book.build([hordeRec]);
assert.strictEqual(book3.games, 1);
assert.strictEqual(Book.pick(book3, 'horde', Chess.HORDE_START, ['b5b6', 'a4a5'], seq([0.5, 0.0])).uci, 'b5b6');
assert.strictEqual(Book.pick(book3, 'classic', Chess.HORDE_START, ['b5b6'], seq([0.5, 0.0])).source, 'engine');

// Enregistrements illisibles ignorés ; base vide -> toujours le moteur.
var book4 = Book.build([rec(['e2e5']), null, { moves: 'pas un tableau' }]);
assert.strictEqual(book4.games, 0);
assert.strictEqual(Book.pick(book4, 'classic', Chess.START, ['e2e4'], seq([0.5, 0.5])).source, 'engine');
assert.strictEqual(Book.pick(null, 'classic', Chess.START, ['e2e4'], seq([0.5, 0.5])).source, 'engine');

// Déduction de variante des anciens enregistrements (sans champ variant).
assert.strictEqual(Book.variantOfRecord({ startFen: Chess.START, partial: false }), 'classic');
assert.strictEqual(Book.variantOfRecord({ startFen: Chess.start960(3, 4), partial: false }), '960');
assert.strictEqual(Book.variantOfRecord({ startFen: Chess.start960Official(3), variant: '960o' }), '960o');
assert.strictEqual(Book.variantOfRecord({ variant: 'koth' }), 'koth');

console.log('gamebook OK');
