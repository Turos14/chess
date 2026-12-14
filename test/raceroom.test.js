var assert = require('assert');
var RaceRoom = require('../public/js/raceroom.js');

/* ---------- Filtres ---------- */
var puzzles = [
  { id: 'a', fen: 'x', solution: ['e2e4'], category: ['Mat en 1', 'Tactique'], difficulty: 'facile' },
  { id: 'b', fen: 'x', solution: ['e2e4'], category: 'mat en 2', difficulty: 'moyen' },
  { id: 'c', fen: 'x', solution: ['e2e4'], category: 'Ouverture', difficulty: 'difficile' },
  { id: 'd', fen: 'x', solution: ['e2e4'] },
  { id: 'e', fen: 'x', solution: [], category: 'Mat en 1' }          // sans coup : jamais jouable
];
assert.deepStrictEqual(RaceRoom.pool(puzzles, {}), ['a', 'b', 'c', 'd'], 'sans filtre : tous les problèmes jouables');
assert.deepStrictEqual(RaceRoom.pool(puzzles, { cats: ['MAT EN 1', 'mat en 2'] }), ['a', 'b'], 'plusieurs catégories, casse ignorée');
assert.deepStrictEqual(RaceRoom.pool(puzzles, { diffs: ['facile', 'difficile'] }), ['a', 'c'], 'plusieurs difficultés');
assert.deepStrictEqual(RaceRoom.pool(puzzles, { cats: ['tactique', 'ouverture'], diffs: ['difficile'] }), ['c'], 'catégories ET difficultés');
assert.deepStrictEqual(RaceRoom.cleanSettings({ cats: [' Mat ', 'mat', ''], diffs: ['facile', 'nul', 'facile'], duration: 7 }),
  { cats: ['mat'], diffs: ['facile'], duration: 180 });
var sh = RaceRoom.shuffle(['a', 'b', 'c', 'd'], function () { return 0; });
assert.deepStrictEqual(sh.slice().sort(), ['a', 'b', 'c', 'd']);

/* ---------- Salle ---------- */
var t = 1000000;
function now() { return t; }
var inbox = {};
function send(cid, msg) { (inbox[cid] = inbox[cid] || []).push(msg); }
function last(cid, k) { var l = (inbox[cid] || []).filter(function (m) { return m.t === k; }); return l[l.length - 1]; }
function st(cid) { return last(cid, 'state').state; }

var room = new RaceRoom({ code: 'ABCDE', send: send, now: now, settings: { cats: ['mat'], duration: 60 }, pool: ['p1', 'p2', 'p3'] });
assert(room.hello('A', { name: 'Alice', role: 'player' }));
assert(room.hello('B', { name: 'Bob', role: 'player' }));
assert(room.hello('S', { name: 'Sam', role: 'spectator' }));
var s = st('A');
assert.strictEqual(s.phase, 'lobby');
assert.strictEqual(s.you, 0);
assert.strictEqual(s.owner, 0, 'le premier joueur est le créateur');
assert.strictEqual(s.duration, 60);
assert.deepStrictEqual(s.cats, ['mat']);
assert.strictEqual(st('S').you, null);
assert.strictEqual(st('S').spectators, 1);
assert(JSON.stringify(s).indexOf('"A"') < 0 && JSON.stringify(s).indexOf('cid') < 0, 'aucun cid dans l’état');

// Homonyme : nom rendu unique
assert(room.hello('A2', { name: 'Alice', role: 'player' }));
assert.strictEqual(st('A2').players[st('A2').you].name, 'Alice 2');
room.leave('A2');
assert.strictEqual(st('A').players.length, 2, 'dans le salon, un joueur parti libère sa place');

// Seul le créateur lance
room.handle('B', { t: 'start' });
assert.ok(/créateur/.test(last('B', 'error').message));
room.handle('S', { t: 'start' });
assert.ok(/spectateur/.test(last('S', 'error').message));
// Réglages changés par le créateur
room.handle('B', { t: 'settings', diffs: ['facile'], duration: 120, pool: ['x'] });
assert.ok(/créateur/.test(last('B', 'error').message));
room.handle('A', { t: 'settings', diffs: ['facile'], duration: 120, pool: [] });
assert.ok(/Aucun problème/.test(last('A', 'error').message));
room.handle('A', { t: 'settings', cats: [], diffs: ['facile', 'moyen'], duration: 120, pool: ['p1', 'p2', 'p3', 'p4'] });
s = st('B');
assert.deepStrictEqual(s.diffs, ['facile', 'moyen']);
assert.strictEqual(s.duration, 120);
assert.strictEqual(s.order.length, 4);

room.handle('A', { t: 'start' });
s = st('B');
assert.strictEqual(s.phase, 'countdown');
assert.strictEqual(s.round, 1);
assert.strictEqual(s.startIn, RaceRoom.COUNTDOWN);
assert.strictEqual(s.left, RaceRoom.COUNTDOWN + 120000);
assert.deepStrictEqual(s.order.slice().sort(), ['p1', 'p2', 'p3', 'p4']);
room.handle('A', { t: 'answer', r: 1, i: 0, ok: true });
assert.ok(/pas en cours/.test(last('A', 'error').message), 'pas de réponse pendant le compte à rebours');
room.handle('A', { t: 'start' });
assert.ok(/déjà lancée/.test(last('A', 'error').message));

t += RaceRoom.COUNTDOWN + 5000;
room.handle('A', { t: 'tick' });
assert.strictEqual(st('B').phase, 'run', 'tick diffuse le changement de phase');
room.handle('A', { t: 'answer', r: 1, i: 0, ok: true });
room.handle('A', { t: 'answer', r: 1, i: 0, ok: true });            // doublon ignoré
room.handle('A', { t: 'answer', r: 0, i: 1, ok: true });            // ancienne manche ignorée
room.handle('B', { t: 'answer', r: 1, i: 0, ok: false });
t += 1000;
room.handle('B', { t: 'answer', r: 1, i: 1, ok: true });
s = st('S');
assert.strictEqual(s.players[0].score, 1);
assert.strictEqual(s.players[0].idx, 1);
assert.strictEqual(s.players[1].score, 1);
assert.strictEqual(s.players[1].errors, 1);
assert.deepStrictEqual(s.ranking, [0, 1], 'à égalité, le premier arrivé au score est devant');

// Arrivée en cours de course : joue avec le temps restant
assert(room.hello('C', { name: 'Chloé', role: 'player' }));
assert.strictEqual(st('C').phase, 'run');
assert.strictEqual(st('C').players[2].idx, 0);

// Bascule d'hôte : Bob reprend avec le dernier état reçu (reçu 2 s plus tôt)
var snap = JSON.parse(JSON.stringify(st('B')));
snap._at = t;
t += 2000;
var inbox2 = {};
var room2 = new RaceRoom({ code: 'ABCDE', now: now, send: function (cid, msg) { (inbox2[cid] = inbox2[cid] || []).push(msg); }, restore: { state: snap } });
assert(room2.hello('B', { name: 'Bob', role: 'player' }));
assert(room2.hello('A', { name: 'Alice', role: 'player' }));
var s2 = inbox2.A.filter(function (m) { return m.t === 'state'; }).pop().state;
assert.strictEqual(s2.you, 0, 'Alice retrouve sa place par son nom');
assert.strictEqual(s2.owner, 0);
assert.strictEqual(s2.players[0].score, 1);
assert.strictEqual(s2.phase, 'run');
assert.strictEqual(s2.left, snap.left - 2000, 'minuteur recalé sur le temps écoulé');
assert.ok(s2.epoch > snap.epoch);

// Fin du temps : plus de réponse acceptée, classement final
t += 200000;
room.handle('B', { t: 'tick' });
s = st('A');
assert.strictEqual(s.phase, 'over');
assert.strictEqual(s.left, 0);
room.handle('A', { t: 'answer', r: 1, i: 1, ok: true });
assert.ok(/pas en cours/.test(last('A', 'error').message));
assert.strictEqual(st('A').players[0].score, 1);

// Nouvelle manche : scores remis à zéro ; un joueur parti reste classé pendant la manche
room.leave('C');
assert.strictEqual(st('A').players.length, 3);
room.handle('A', { t: 'start' });
s = st('A');
assert.strictEqual(s.round, 2);
assert.strictEqual(s.players[0].score, 0);
assert.strictEqual(s.players[1].errors, 0);

// Fin anticipée quand tous les joueurs connectés ont épuisé les problèmes
var r3 = new RaceRoom({ code: 'Z', send: function () {}, now: now, settings: { duration: 60 }, pool: ['q1'] });
r3.hello('A', { name: 'A', role: 'player' });
r3.handle('A', { t: 'start' });
t += RaceRoom.COUNTDOWN;
assert.strictEqual(r3.phase(), 'run');
r3.handle('A', { t: 'answer', r: 1, i: 0, ok: true });
assert.strictEqual(r3.phase(), 'over');

// Le créateur parti, un autre joueur peut lancer
var inbox4 = {};
var r4 = new RaceRoom({ code: 'Y', send: function (cid, msg) { (inbox4[cid] = inbox4[cid] || []).push(msg); }, now: now, pool: ['q1'] });
r4.hello('A', { name: 'A', role: 'player' });
r4.hello('B', { name: 'B', role: 'player' });
r4.leave('A');
assert.strictEqual(r4.players[0].owner, true, 'dans le salon, le créateur parti est remplacé');
r4.handle('B', { t: 'start' });
assert.strictEqual(r4.phase(), 'countdown');

// Salle complète
var r5 = new RaceRoom({ code: 'X', send: function () {}, now: now, pool: ['q1'] });
for (var i = 0; i < RaceRoom.MAX_PLAYERS; i++) assert(r5.hello('c' + i, { name: 'J' + i, role: 'player' }));
assert(!r5.hello('extra', { name: 'Trop', role: 'player' }));
assert(r5.hello('extra', { name: 'Trop', role: 'spectator' }));

console.log('raceroom OK');
