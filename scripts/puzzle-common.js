/* Outils communs aux scripts lancés par les Actions GitHub sur les tickets de problèmes
 * (scripts/puzzle-intake.js, scripts/puzzle-edit.js) : lecture des champs d'un ticket créé via un formulaire
 * GitHub, validation d'un problème avec le vrai moteur d'échecs (public/js/chess.js, le même que le site),
 * commentaires sur le ticket et publication de public/data/puzzles.json. */
'use strict';
var path = require('path');
var fs = require('fs');
var cp = require('child_process');
var Chess = require(path.join(__dirname, '..', 'public', 'js', 'chess.js'));
var PuzzleTree = require(path.join(__dirname, '..', 'public', 'js', 'puzzletree.js'));

var DATA_PATH = path.join(__dirname, '..', 'public', 'data', 'puzzles.json');
var DIFFICULTY_MAP = { 'Facile': 'facile', 'Moyen': 'moyen', 'Difficile': 'difficile' };
var DESCRIPTION_MAX = 1000;

function sh(cmd) { return cp.execSync(cmd, { stdio: 'pipe', encoding: 'utf8' }); }

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Le relais (relais/lib/ticket.js) insère des espaces de largeur nulle (U+200B) dans les textes libres pour
// neutraliser mentions et références croisées GitHub : on les retire à la lecture pour que les données publiées
// restent propres (sans effet sur les tickets créés via les formulaires GitHub, qui n'en contiennent pas).
function clean(v) { return v.replace(/\u200b/g, ''); }

// Le corps d'un ticket créé via un formulaire GitHub est formaté en "### <Label>\n\n<valeur>" par champ.
function field(body, label) {
  var re = new RegExp('### ' + escapeRe(label) + '\\s*\\n+([^\\n]*)');
  var m = body.match(re);
  if (!m) return '';
  var v = clean(m[1]).replace(/^\s+|\s+$/g, '');
  return v === '_No response_' ? '' : v;
}

// Champ sur plusieurs lignes (textarea) : tout jusqu'au titre de champ suivant ("### …") ou la fin du ticket.
function fieldBlock(body, label) {
  var re = new RegExp('### ' + escapeRe(label) + '[ \\t]*\\r?\\n([\\s\\S]*?)(?=\\r?\\n### |$)');
  var m = body.match(re);
  if (!m) return '';
  var v = clean(m[1]).replace(/\r\n/g, '\n').replace(/^\s+|\s+$/g, '');
  return v === '_No response_' ? '' : v;
}

// Lit et valide les champs communs à une proposition et à une modification.
// Retourne { error: '…' } ou { puzzle: {fen, solution, title, category, difficulty, description} }.
function readPuzzleFields(body) {
  var fen = field(body, 'FEN de départ');
  var solutionRaw = field(body, 'Solution');
  var title = field(body, 'Titre (optionnel)') || null;
  // Plusieurs catégories possibles, séparées par des virgules : stockées en liste (un onglet par catégorie sur le
  // site), ou en simple texte s'il n'y en a qu'une (format historique).
  var categories = field(body, 'Catégorie (optionnel)').split(',').map(function (c) { return c.replace(/^\s+|\s+$/g, ''); }).filter(function (c) { return c; });
  var category = categories.length > 1 ? categories : (categories[0] || null);
  var difficultyLabel = field(body, 'Niveau de difficulté (optionnel)');
  var difficulty = difficultyLabel ? DIFFICULTY_MAP[difficultyLabel] : null;
  var description = fieldBlock(body, 'Description (optionnel)') || null;

  if (!fen) return { error: 'FEN manquante (ou champ illisible).' };
  if (!solutionRaw) return { error: 'Solution manquante.' };
  if (difficultyLabel && !difficulty) return { error: 'Niveau de difficulté invalide : « ' + difficultyLabel + ' » (attendu : Facile, Moyen ou Difficile).' };
  if (description && description.length > DESCRIPTION_MAX) return { error: 'Description trop longue (' + description.length + ' caractères, maximum ' + DESCRIPTION_MAX + ').' };

  // Solution avec branches possibles (« d1h5 g7g6 (g8f6 h5f7) h5f7 », voir public/js/puzzletree.js) : `solution` garde
  // la ligne principale (lue par les anciennes versions de l'appli), `variations` l'arbre complet s'il a des branches.
  var parsed = PuzzleTree.parse(solutionRaw);
  if (parsed.error) return { error: parsed.error };
  var err = PuzzleTree.validate(fen, parsed.tree, Chess);
  if (err) return { error: err };
  var variations = PuzzleTree.branched(parsed.tree) ? PuzzleTree.toText(parsed.tree) : null;
  return { puzzle: { fen: fen, solution: PuzzleTree.mainLine(parsed.tree), variations: variations, title: title, category: category,
    difficulty: difficulty, description: description } };
}

function comment(issueNumber, msg) {
  var f = path.join(require('os').tmpdir(), 'puzzle-comment-' + issueNumber + '.md');
  fs.writeFileSync(f, msg);
  sh('gh issue comment ' + issueNumber + ' --body-file ' + JSON.stringify(f));
}

function loadList() { return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')); }

// Écrit la liste, commit + push si elle a changé, puis déclenche le déploiement. Retourne false si rien n'a changé.
function publish(list, commitMsg) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(list, null, 2) + '\n');
  sh('git config user.name "github-actions[bot]"');
  sh('git config user.email "41898282+github-actions[bot]@users.noreply.github.com"');
  sh('git add public/data/puzzles.json');
  if (cp.spawnSync('git', ['diff', '--cached', '--quiet']).status === 0) return false;
  sh('git commit -m ' + JSON.stringify(commitMsg.replace(/"/g, '\'')));
  sh('git push');
  // Un push effectué avec le GITHUB_TOKEN par défaut ne redéclenche pas les autres workflows déclenchés sur
  // "push" (limitation volontaire de GitHub, anti-boucle) : .github/workflows/deploy.yml ne se relancerait
  // donc jamais tout seul. On le déclenche explicitement (il a un trigger workflow_dispatch prévu pour ça).
  try { sh('gh workflow run deploy.yml --ref main'); console.log('Déploiement Pages déclenché.'); }
  catch (e) { console.log('Avertissement : déclenchement du déploiement impossible (' + e.message + ').'); }
  return true;
}

/* ---------- Traitement en lot (une approbation multiple = un seul déploiement) ----------
 * Les workflows puzzle-intake/edit/delete/race se déclenchent ticket par ticket, mais ils partagent le même
 * groupe de concurrence : le premier lancement venu traite d’un coup TOUS les tickets approuvés en attente
 * (approuvés par étiquette « *-approved » ou par commentaire-marqueur de Turos14), avec un seul commit et un
 * seul déclenchement de déploiement (publish). Les lancements suivants du même lot ne trouvent plus rien et
 * sortent sans rien faire. Un ticket dont la validation a déjà échoué (commentaire ❌ du bot, sans nouvelle
 * approbation depuis) est sauté, sauf le ticket déclencheur du lancement (approbation fraîche). */

var KIND_LABELS_PENDING = { propose: 'puzzle-pending', edit: 'edit-puzzle', delete: 'delete-puzzle', race: 'race-puzzle' };
var KIND_LABELS_APPROVED = { propose: 'puzzle-approved', edit: 'edit-approved', delete: 'delete-approved', race: 'race-approved' };
var KIND_NAMES_FR = { propose: 'proposition', edit: 'modification', delete: 'suppression', race: 'courses' };

function labelNames(issue) {
  return (issue.labels || []).map(function (l) { return typeof l === 'string' ? l : (l && l.name) || ''; });
}
function commentLogin(c) {
  if (!c) return '';
  var a = c.author;
  return typeof a === 'string' ? a : (a && a.login) || c.login || '';
}
function classifyKind(issue) {
  var names = labelNames(issue), kinds = ['propose', 'edit', 'delete', 'race'], i;
  for (i = 0; i < kinds.length; i++) if (names.indexOf(KIND_LABELS_PENDING[kinds[i]]) >= 0) return kinds[i];
  return null;
}
// Approbation : étiquette « *-approved », ou commentaire-marqueur « <!-- admin-approve:<type> --> » de Turos14 (OWNER).
function approvalInfo(issue, kind) {
  if (labelNames(issue).indexOf(KIND_LABELS_APPROVED[kind]) >= 0) return { approved: true, at: null };
  var marker = '<!-- admin-approve:' + kind + ' -->', comments = issue.comments || [], i;
  for (i = 0; i < comments.length; i++) {
    var c = comments[i];
    if (commentLogin(c) === 'Turos14' && c.authorAssociation === 'OWNER' && String(c.body || '').indexOf(marker) >= 0) {
      return { approved: true, at: c.createdAt || null };
    }
  }
  return { approved: false, at: null };
}
// Déjà rejeté par le bot (commentaire ❌) sans approbation plus récente : ne pas retraiter en lot.
function alreadyFailed(issue, kind) {
  var comments = issue.comments || [], failedAt = null, approvedAt = approvalInfo(issue, kind).at, i, c;
  for (i = 0; i < comments.length; i++) {
    c = comments[i];
    if (commentLogin(c) === 'github-actions[bot]' && String(c.body || '').indexOf('❌') === 0) failedAt = c.createdAt || '';
  }
  if (!failedAt) return false;
  return !(approvedAt && approvedAt > failedAt);
}

// Courses : active/désactive des problèmes dans la liste (fonction pure, reprise de puzzle-race.js).
function applyRace(list, on, off) {
  var changed = [], notFound = [];
  function each(idList, enable) {
    idList.forEach(function (id) {
      var p = null, k;
      for (k = 0; k < list.length; k++) if (list[k].id === id) p = list[k];
      if (!p) { notFound.push(id); return; }
      if (enable ? p.race === false : p.race !== false) changed.push(id);
      if (enable) delete p.race; else p.race = false;
    });
  }
  each(on, true); each(off, false);
  return { changed: changed, notFound: notFound };
}

function idsFrom(body, label) { return field(body, label).split(/[\s,]+/).filter(function (s) { return s; }); }
function sameEntry(a, b) {
  var keys = ['fen', 'solution', 'variations', 'title', 'author', 'category', 'difficulty', 'description', 'race'], i;
  for (i = 0; i < keys.length; i++) if (JSON.stringify(a[keys[i]]) !== JSON.stringify(b[keys[i]])) return false;
  return true;
}

// Applique un ticket approuvé à la liste (en mémoire) : { ok, close, changed, commentText, ... }.
// Ne commente ni ne publie rien : c’est processBatch qui le fait, une fois pour tout le lot.
function applyIssue(list, issue) {
  var body = issue.body || '', kind = issue.kind, num = issue.number;
  if (kind === 'propose') {
    var read = readPuzzleFields(body);
    if (read.error) return { ok: false, close: false, changed: false, commentText: '❌ ' + read.error + '\n\nModifie ce ticket (le champ en cause) : puis approuve de nouveau la demande dans l’admin (ou retire et remets l’étiquette `puzzle-approved`) (le ticket est revérifié à chaque nouvelle approbation, pas à la simple modification).' };
    var p = read.puzzle;
    var puzzle = {
      id: 'gh-' + num, fen: p.fen, solution: p.solution, variations: p.variations || undefined, title: p.title,
      author: field(body, 'Pseudo (optionnel)') || issue.login || 'quelqu’un',
      category: p.category, difficulty: p.difficulty, description: p.description, addedAt: Date.now()
    };
    var idx = -1, k;
    for (k = 0; k < list.length; k++) if (list[k].id === puzzle.id) idx = k;
    if (idx >= 0) list[idx] = puzzle; else list.push(puzzle);
    return { ok: true, close: true, changed: true, commentText: '✅ Problème ajouté ! Visible sur le site d’ici une minute (le temps que la page se republie).' };
  }
  if (kind === 'edit') {
    function fail(msg) {
      return { ok: false, close: false, changed: false, commentText: '❌ ' + msg + '\n\nCorrige ce ticket, puis approuve de nouveau la demande dans l’admin (ou retire et remets l’étiquette `edit-approved`).' };
    }
    var id = field(body, 'Identifiant du problème');
    if (!id) return fail('Identifiant du problème manquant (ou champ illisible).');
    var eidx = -1, j;
    for (j = 0; j < list.length; j++) if (list[j].id === id) eidx = j;
    if (eidx < 0) return fail('Problème `' + id + '` introuvable (déjà supprimé, ou identifiant invalide).');
    var eread = readPuzzleFields(body);
    if (eread.error) return fail(eread.error);
    var old = list[eidx], ep = eread.puzzle;
    var cand = {
      id: old.id, fen: ep.fen, solution: ep.solution, variations: ep.variations || undefined, title: ep.title, author: old.author,
      category: ep.category, difficulty: ep.difficulty, description: ep.description, race: old.race, addedAt: old.addedAt
    };
    if (sameEntry(cand, old)) {
      return { ok: true, close: true, changed: false, commentText: 'ℹ️ Aucune différence avec la version actuelle de `' + id + '` : rien à modifier.' };
    }
    cand.editedAt = Date.now();
    list[eidx] = cand;
    return { ok: true, close: true, changed: true, commentText: '✅ Problème `' + id + '` modifié ! Visible sur le site d’ici une minute (le temps que la page se republie).' };
  }
  if (kind === 'delete') {
    var idsRaw = field(body, 'Identifiant(s) du/des problème(s)');
    if (!idsRaw) return { ok: false, close: false, changed: false, commentText: '❌ Aucun identifiant fourni (ou champ illisible). Modifie ce ticket pour en indiquer au moins un.' };
    var ids = idsRaw.split(/[\s,]+/).filter(function (s) { return s; });
    var removed = [], notFound = [];
    ids.forEach(function (one) {
      var at = -1, k;
      for (k = 0; k < list.length; k++) if (list[k].id === one) at = k;
      if (at >= 0) { list.splice(at, 1); removed.push(one); } else notFound.push(one);
    });
    var msg = '';
    if (removed.length) msg += '✅ Supprimé(s) : ' + removed.map(function (i) { return '`' + i + '`'; }).join(', ') + '.\n';
    if (notFound.length) msg += (msg ? '\n' : '') + '⚠️ Introuvable(s) (déjà supprimé ou identifiant invalide) : ' + notFound.map(function (i) { return '`' + i + '`'; }).join(', ') + '.\n';
    if (removed.length) msg += '\nVisible sur le site d’ici une minute (le temps que la page se republie).';
    return { ok: true, close: true, changed: removed.length > 0, commentText: msg };
  }
  if (kind === 'race') {
    var on = idsFrom(body, 'Activer pour les courses'), off = idsFrom(body, 'Désactiver pour les courses');
    if (!on.length && !off.length) return { ok: false, close: false, changed: false, commentText: '❌ Aucun identifiant à activer ou désactiver (ou champs illisibles).' };
    var rr = applyRace(list, on, off);
    return { ok: true, close: true, changed: rr.changed.length > 0, on: on, off: off, race: rr };
  }
  return { ok: false, close: false, changed: false, commentText: '❌ Type de ticket inconnu.' };
}

function raceComment(r, published) {
  var msg = '';
  if (r.on.length) msg += '✅ Activé(s) pour les courses : ' + r.on.filter(function (i) { return r.race.notFound.indexOf(i) < 0; }).map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  if (r.off.length) msg += '🚫 Désactivé(s) pour les courses : ' + r.off.filter(function (i) { return r.race.notFound.indexOf(i) < 0; }).map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  if (r.race.notFound.length) msg += '\n⚠️ Introuvable(s) : ' + r.race.notFound.map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  msg += published ? '\nVisible sur le site d’ici une minute.' : '\nAucun changement à publier.';
  return msg;
}

function fetchIssues() {
  return JSON.parse(sh('gh issue list --state open --limit 300 --json number,title,body,labels,author,comments'));
}
function loadIssue(number) {
  try { return JSON.parse(sh('gh issue view ' + number + ' --json number,title,body,labels,author,comments')); }
  catch (e) { return null; }
}
function asPending(issue) {
  var kind = classifyKind(issue);
  if (!kind || !approvalInfo(issue, kind).approved) return null;
  issue.kind = kind;
  issue.login = issue.author && issue.author.login;
  return issue;
}

// Traite tout le lot approuvé en attente (voir l’en-tête de section). triggerNumber = ticket de l’événement
// à l’origine du lancement (toujours retraité, même après un échec précédent). Un seul publish à la fin.
function processBatch(triggerNumber) {
  var trig = parseInt(triggerNumber, 10) || null, issues = fetchIssues(), selected = [], i;
  for (i = 0; i < issues.length; i++) { var one = asPending(issues[i]); if (one) selected.push(one); }
  if (trig && !selected.some(function (s) { return s.number === trig; })) {
    var single = loadIssue(trig), sp = single && asPending(single);
    if (sp) selected.push(sp);
  }
  selected = selected.filter(function (s) { return s.number === trig || !alreadyFailed(s, s.kind); });
  selected.sort(function (a, b) { return a.number - b.number; });
  if (!selected.length) { console.log('Aucun ticket approuvé en attente (lot déjà traité, ou rien à faire).'); return { processed: 0, published: false }; }
  var list = loadList(), results = [];
  selected.forEach(function (iss) {
    var r = applyIssue(list, iss);
    r.number = iss.number; r.kind = iss.kind;
    results.push(r);
  });
  var oks = results.filter(function (r) { return r.ok; });
  var published = false;
  if (oks.length) {
    var msg = 'Lot de modération : ' + oks.map(function (r) { return '#' + r.number + ' (' + KIND_NAMES_FR[r.kind] + ')'; }).join(', ');
    published = publish(list, msg.length > 180 ? msg.slice(0, 177) + '…' : msg);
  }
  results.forEach(function (r) {
    comment(r.number, r.kind === 'race' && r.ok ? raceComment(r, published) : r.commentText);
    if (r.close) sh('gh issue close ' + r.number);
  });
  console.log('Lot traité : ' + results.length + ' ticket(s) (' + oks.length + ' appliqué(s)), publié=' + published + '.');
  return { processed: results.length, published: published };
}

module.exports = {
  sh: sh, field: field, fieldBlock: fieldBlock, readPuzzleFields: readPuzzleFields,
  comment: comment, loadList: loadList, publish: publish, DESCRIPTION_MAX: DESCRIPTION_MAX,
  classifyKind: classifyKind, approvalInfo: approvalInfo, alreadyFailed: alreadyFailed,
  applyIssue: applyIssue, applyRace: applyRace, processBatch: processBatch
};
