var assert = require('assert');
var Chess = require('../public/js/chess.js');
var T = require('../public/js/puzzletree.js');

// Ligne simple
var r = T.parse('d1h5 g7g6 h5f7');
assert(!r.error);
assert.deepStrictEqual(T.mainLine(r.tree), ['d1h5', 'g7g6', 'h5f7']);
assert.strictEqual(T.branched(r.tree), false);
assert.strictEqual(T.toText(r.tree), 'd1h5 g7g6 h5f7');

// Branches et sous-branches (aller-retour texte)
var txt = 'e2e4 e7e5 (c7c5 g1f3 (b1c3 b8c6) d7d6) (e7e6 d2d4) g1f3 b8c6';
r = T.parse(txt);
assert(!r.error, r.error);
assert.strictEqual(T.toText(r.tree), txt);
assert.deepStrictEqual(T.mainLine(r.tree), ['e2e4', 'e7e5', 'g1f3', 'b8c6']);
assert.strictEqual(T.branched(r.tree), true);
assert.strictEqual(T.size(r.tree), 11);
var e4 = r.tree.c[0];
assert.deepStrictEqual(e4.c.map(function (n) { return n.m; }), ['e7e5', 'c7c5', 'e7e6']);
assert.deepStrictEqual(e4.c[1].c.map(function (n) { return n.m; }), ['g1f3', 'b1c3']);
assert.strictEqual(T.validate(Chess.START, r.tree, Chess), null);
// Plusieurs premiers coups possibles
r = T.parse('e2e4 (d2d4) (c2c4 e7e5)');
assert.deepStrictEqual(r.tree.c.map(function (n) { return n.m; }), ['e2e4', 'd2d4', 'c2c4']);
assert.strictEqual(T.toText(r.tree), 'e2e4 (d2d4) (c2c4 e7e5)');
// Espaces libres autour des parenthèses, majuscules, doublons fusionnés
assert.strictEqual(T.toText(T.parse(' E2E4  e7e5(e7e6)(e7e5 g1f3) ').tree), 'e2e4 e7e5 (e7e6) g1f3');

// Erreurs
['', '(e2e4)', 'e2e4 (', 'e2e4 )', 'e2e4 ()', 'e2e4 (e7e5', 'e2e4 x', 'e2-e4'].forEach(function (t) { assert(T.parse(t).error, t); });
assert(/illégal/.test(T.validate(Chess.START, T.parse('e2e4 e7e5 (e7e4)').tree, Chess)));
assert(/illégal/.test(T.validate(Chess.START, T.parse('e2e4 (e2e5)').tree, Chess)));
assert(T.parse(new Array(302).join('e2e4 e7e5 ')).error, 'trop de coups');

// Problème : `variations` prioritaire, sinon `solution`
assert.deepStrictEqual(T.mainLine(T.fromPuzzle({ solution: ['e2e4'] })), ['e2e4']);
assert.strictEqual(T.fromPuzzle({ solution: ['e2e4'], variations: 'e2e4 (d2d4)' }).c.length, 2);
assert.strictEqual(T.fromPuzzle({ solution: ['e2e4'], variations: '((' }).c.length, 1, 'variations illisibles : repli');

// Recherche d'un coup joué ; promotion
var pr = T.parse('a7a8q (a7a8n)').tree;
assert.strictEqual(T.find(pr, 'a7', 'a8', 'n').m, 'a7a8n');
assert.strictEqual(T.find(pr, 'a7', 'a8', 'q').m, 'a7a8q');
assert.strictEqual(T.find(pr, 'a7', 'a8', 'r'), null);
assert.strictEqual(T.validate('7k/P7/8/8/8/8/8/K7 w - - 0 1', pr, Chess), null);
var c = T.clone(pr); c.c.pop();
assert.strictEqual(pr.c.length, 2, 'clone indépendant');

console.log('puzzletree OK');
