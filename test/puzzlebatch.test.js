// Traitement en lot des tickets approuvés (scripts/puzzle-common.js) : classification d’un ticket,
// détection de l’approbation (étiquette ou commentaire-marqueur), garde anti-doublon après échec,
// et application d’une proposition / modification / suppression / changement « Courses » à la liste.
// processBatch lui-même (gh, commit, déploiement) n’est pas rejoué ici : il enchaîne ces fonctions.
var assert = require('assert');
var buildIssue = require('../relais/lib/ticket.js').buildIssue;
var C = require('../scripts/puzzle-common.js');

function issue(o) {
  o = o || {};
  return { number: o.number || 1, kind: o.kind, body: o.body || '', login: o.login || 'quelquun' };
}

// Classification par l’étiquette de file (objets {name} comme l’API GitHub, ou chaînes simples).
assert.strictEqual(C.classifyKind({ labels: [{ name: 'puzzle-pending' }] }), 'propose');
assert.strictEqual(C.classifyKind({ labels: ['edit-puzzle'] }), 'edit');
assert.strictEqual(C.classifyKind({ labels: [{ name: 'delete-puzzle' }] }), 'delete');
assert.strictEqual(C.classifyKind({ labels: [{ name: 'race-puzzle' }] }), 'race');
assert.strictEqual(C.classifyKind({ labels: [{ name: 'bug' }] }), null);
assert.strictEqual(C.classifyKind({}), null);

// Approbation : étiquette « *-approved » ou commentaire-marqueur de Turos14 (OWNER) du bon type.
assert.strictEqual(C.approvalInfo({ labels: [{ name: 'puzzle-approved' }] }, 'propose').approved, true);
assert.strictEqual(C.approvalInfo({ labels: [{ name: 'edit-approved' }] }, 'propose').approved, false);
var marker = { author: { login: 'Turos14' }, authorAssociation: 'OWNER', body: 'Approuvé.\n\n<!-- admin-approve:delete -->', createdAt: '2026-12-01T00:00:00Z' };
assert.strictEqual(C.approvalInfo({ labels: [], comments: [marker] }, 'delete').approved, true);
assert.strictEqual(C.approvalInfo({ labels: [], comments: [marker] }, 'delete').at, '2026-12-01T00:00:00Z');
assert.strictEqual(C.approvalInfo({ labels: [], comments: [marker] }, 'propose').approved, false);
var fakeMarker = { author: { login: 'mallory' }, authorAssociation: 'NONE', body: '<!-- admin-approve:delete -->', createdAt: '2026-12-01T00:00:00Z' };
assert.strictEqual(C.approvalInfo({ labels: [], comments: [fakeMarker] }, 'delete').approved, false);
assert.strictEqual(C.approvalInfo({ labels: [] }, 'propose').approved, false);

// Garde anti-doublon : commentaire ❌ du bot sans approbation plus récente = déjà traité (échoué).
var botFail = { author: { login: 'github-actions[bot]' }, authorAssociation: 'NONE', body: '❌ FEN invalide', createdAt: '2026-12-02T00:00:00Z' };
assert.strictEqual(C.alreadyFailed({ labels: [{ name: 'puzzle-approved' }], comments: [botFail] }, 'propose'), true);
var reapproved = { labels: [{ name: 'puzzle-pending' }], comments: [botFail, { author: { login: 'Turos14' }, authorAssociation: 'OWNER', body: '<!-- admin-approve:propose -->', createdAt: '2026-12-03T00:00:00Z' }] };
assert.strictEqual(C.alreadyFailed(reapproved, 'propose'), false);
assert.strictEqual(C.alreadyFailed({ labels: [], comments: [] }, 'propose'), false);

// Proposition valide : ajoutée avec l’id gh-<ticket> ; invalide : rejetée, rien n’est ajouté.
var prop = buildIssue({ kind: 'propose', fen: '7k/6pp/8/8/8/8/8/5R1K w - - 0 1', solution: 'f1f8', title: 'Mat du couloir', author: 'Zoé' });
var list = [];
var r = C.applyIssue(list, issue({ number: 42, kind: 'propose', body: prop.body }));
assert.strictEqual(r.ok, true); assert.strictEqual(r.close, true); assert.strictEqual(r.changed, true);
assert.strictEqual(list.length, 1); assert.strictEqual(list[0].id, 'gh-42'); assert.strictEqual(list[0].title, 'Mat du couloir'); assert.strictEqual(list[0].author, 'Zoé');
var bad = C.applyIssue(list, issue({ number: 43, kind: 'propose', body: '### FEN de départ\n\npas une fen\n\n### Solution\n\ne2e4\n' }));
assert.strictEqual(bad.ok, false); assert.strictEqual(bad.close, false); assert.strictEqual(list.length, 1);
assert(bad.commentText.indexOf('❌') === 0);

// Modification : auteur, date d’ajout et drapeau « Courses » conservés ; modification identique = rien à changer.
var edBody = buildIssue({ kind: 'edit', id: 'gh-30', fen: '6rk/3K2pp/8/4N3/8/8/8/8 w - - 0 1', solution: 'e5f7', title: 'Étouffé', description: 'Le cavalier mate.' }).body;
var list2 = [{ id: 'gh-30', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', solution: ['a1a2'], title: 'Avant', author: 'Zoé', addedAt: 5, race: false }];
r = C.applyIssue(list2, issue({ number: 7, kind: 'edit', body: edBody }));
assert.strictEqual(r.ok, true); assert.strictEqual(r.changed, true);
assert.strictEqual(list2[0].title, 'Étouffé'); assert.strictEqual(list2[0].author, 'Zoé');
assert.strictEqual(list2[0].addedAt, 5); assert.strictEqual(list2[0].race, false); assert(list2[0].editedAt >= 0);
r = C.applyIssue(list2, issue({ number: 8, kind: 'edit', body: edBody }));
assert.strictEqual(r.ok, true); assert.strictEqual(r.changed, false); assert(r.commentText.indexOf('ℹ️') === 0);
r = C.applyIssue(list2, issue({ number: 9, kind: 'edit', body: buildIssue({ kind: 'edit', id: 'gh-999', fen: '6rk/3K2pp/8/4N3/8/8/8/8 w - - 0 1', solution: 'e5f7' }).body }));
assert.strictEqual(r.ok, false); assert.strictEqual(r.close, false);

// Suppression : présents retirés, absents signalés, ticket fermé dans les deux cas.
var list3 = [{ id: 'gh-1' }, { id: 'gh-2' }];
r = C.applyIssue(list3, issue({ number: 5, kind: 'delete', body: buildIssue({ kind: 'delete', ids: 'gh-1, gh-99' }).body }));
assert.strictEqual(r.ok, true); assert.strictEqual(r.changed, true);
assert.deepStrictEqual(list3.map(function (p) { return p.id; }), ['gh-2']);
assert(r.commentText.indexOf('✅') === 0 && r.commentText.indexOf('gh-99') >= 0);
r = C.applyIssue(list3, issue({ number: 6, kind: 'delete', body: '### Identifiant(s) du/des problème(s)\n\n_No response_\n' }));
assert.strictEqual(r.ok, false); assert.strictEqual(list3.length, 1);

// Courses : activation / désactivation dans la liste, absents signalés.
var list4 = [{ id: 'gh-1', race: false }, { id: 'gh-2' }];
r = C.applyIssue(list4, issue({ number: 3, kind: 'race', body: buildIssue({ kind: 'race', on: ['gh-1', 'gh-99'], off: ['gh-2'] }).body }));
assert.strictEqual(r.ok, true); assert.strictEqual(r.changed, true);
assert.deepStrictEqual(list4, [{ id: 'gh-1' }, { id: 'gh-2', race: false }]);
assert.deepStrictEqual(r.race.notFound, ['gh-99']);
r = C.applyIssue(list4, issue({ number: 4, kind: 'race', body: '### Activer pour les courses\n\n_No response_\n\n### Désactiver pour les courses\n\n_No response_\n' }));
assert.strictEqual(r.ok, false);

console.log('puzzle batch OK');
