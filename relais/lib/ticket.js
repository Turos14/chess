/* Relais des problèmes : transforme une demande envoyée par l'appli (proposer / modifier / supprimer un problème)
 * en ticket GitHub, au format exact des formulaires de .github/ISSUE_TEMPLATE/ (« ### <Libellé>\n\n<valeur> »),
 * pour que les Actions existantes (scripts/puzzle-*.js) le traitent sans changement. Module pur, testé sous Node
 * (test/relais.test.js) — aucune vérification d'échecs ici : la FEN et la solution sont revalidées par l'Action
 * avec public/js/chess.js avant toute publication (le site les a aussi vérifiées avant l'envoi).
 *
 * Étiquettes posées : une proposition attend l'approbation de Turos14 (`puzzle-pending`, puis `puzzle-approved`
 * posée à la main déclenche l'intégration) ; modification et suppression gardent leur circuit d'approbation
 * habituel (`edit-puzzle` + `edit-approved`, `delete-puzzle` + `delete-approved`). */
'use strict';

var LIMITS = { fen: 100, solution: 2000, title: 80, author: 30, category: 120, description: 1000, reason: 300, id: 20, ids: 3000 };
var DIFFICULTY_LABEL = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' };
var NO_RESPONSE = '_No response_';

function str(v) { return v == null ? '' : String(v); }

// Une seule ligne, sans caractères de contrôle ni « ### » qui casserait la lecture des champs du ticket.
function line(v) {
  return str(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/#{3,}/g, '#').replace(/^\s+|\s+$/g, '');
}
// Plusieurs lignes autorisées (description), mais aucune ne doit commencer par « ### ».
function block(v) {
  return str(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ')
    .replace(/^[ \t]*#{3,}/gm, '#').replace(/^\s+|\s+$/g, '');
}

// Neutralisation des mentions et références croisées dans les textes libres du visiteur : le ticket est créé avec
// le jeton de Turos14, donc sans cela un « @nom » notifierait quelqu'un et « #12 », « owner/repo#12 », « GH-12 » ou
// une URL d'issue/PR GitHub créeraient un lien (et une mention croisée visible dans l'autre ticket). On insère un
// espace de largeur nulle (U+200B, ZWSP) qui casse la détection de GitHub sans changer l'aspect du texte :
//   « @ » -> « @ZWSP »   « # » suivi d'un chiffre -> « #ZWSP »   « GH- » suivi d'un chiffre -> « GH-ZWSP »
//   « github.com » -> « githubZWSP.com » (aucune URL github.com ne peut plus devenir un lien).
// Le ZWSP saisi par le visiteur est d'abord retiré, pour que l'opération soit réversible sans ambiguïté :
// scripts/puzzle-common.js retire tous les ZWSP à la lecture, les données publiées restent propres.
var ZWSP = '\u200b';
function neutralize(v) {
  return str(v).replace(/\u200b/g, '')
    .replace(/@/g, '@' + ZWSP)
    .replace(/#(?=\d)/g, '#' + ZWSP)
    .replace(/(GH-)(?=\d)/gi, '$1' + ZWSP)
    .replace(/github(?=\.com)/gi, function (m) { return m + ZWSP; });
}

function check(name, value, required) {
  if (required && !value) return 'Champ manquant : ' + name + '.';
  if (value.length > LIMITS[name]) return 'Champ trop long : ' + name + ' (' + LIMITS[name] + ' caractères maximum).';
  return null;
}

function body(fields) {
  return fields.map(function (f) { return '### ' + f[0] + '\n\n' + (f[1] || NO_RESPONSE); }).join('\n\n') + '\n';
}

// Coups UCI séparés par des espaces, avec branches éventuelles entre parenthèses (« d1h5 g7g6 (g8f6 h5f7) h5f7 ») :
// forme et parenthèses seulement, la légalité des coups est revérifiée par l'Action GitHub (public/js/puzzletree.js).
function validSolution(s) {
  var tokens = s.replace(/([()])/g, ' $1 ').split(/\s+/).filter(Boolean), depth = 0, prevMove = false, i;
  if (!tokens.length || tokens[0] === '(') return false;
  for (i = 0; i < tokens.length; i++) {
    if (tokens[i] === '(') { if (!prevMove) return false; depth++; prevMove = false; }
    else if (tokens[i] === ')') { if (!depth || tokens[i - 1] === '(') return false; depth--; prevMove = true; }
    else if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tokens[i])) prevMove = true;
    else return false;
  }
  return depth === 0;
}

// Champs communs à une proposition et à une modification. Retourne { error } ou { fields, title }.
function puzzleFields(d) {
  var fen = line(d.fen), solution = line(d.solution).replace(/\s*\(\s*/g, ' (').replace(/\s*\)/g, ')').replace(/^\s+/, '').split(/\s+/).join(' ');
  var title = line(d.title), category = line(d.category), description = block(d.description);
  var difficulty = d.difficulty ? DIFFICULTY_LABEL[line(d.difficulty).toLowerCase()] : '';
  var err = check('fen', fen, true) || check('solution', solution, true) || check('title', title) ||
    check('category', category) || check('description', description);
  if (err) return { error: err };
  if (d.difficulty && !difficulty) return { error: 'Niveau de difficulté invalide.' };
  if (!/^[1-8pnbrqkPNBRQK\/]+ [wb] [-A-Ha-hKQkq]+ [-a-h1-8]+( \d+ \d+)?$/.test(fen)) return { error: 'FEN invalide.' };
  if (!validSolution(solution)) return { error: 'Solution invalide (coups UCI attendus, ex : e2e4 ; branches entre parenthèses).' };
  title = neutralize(title); category = neutralize(category); description = neutralize(description);
  return {
    title: title,
    fields: [['FEN de départ', fen], ['Solution', solution], ['Titre (optionnel)', title]],
    tail: [['Catégorie (optionnel)', category], ['Niveau de difficulté (optionnel)', difficulty], ['Description (optionnel)', description]]
  };
}

// d : { kind: 'propose'|'edit'|'delete'|'race', ... } (race : { on: ids, off: ids }). Retourne { error } ou { title, body, labels }.
function buildIssue(d) {
  d = d || {};
  var p, id, err;
  if (d.kind === 'propose') {
    p = puzzleFields(d);
    if (p.error) return p;
    var author = line(d.author) || 'anonyme';
    if ((err = check('author', author))) return { error: err };
    author = neutralize(author);
    return {
      title: '[Problème] ' + (p.title || 'sans titre'),
      body: body(p.fields.concat([['Pseudo (optionnel)', author]], p.tail)),
      labels: ['puzzle-pending']
    };
  }
  if (d.kind === 'edit') {
    id = line(d.id);
    if ((err = check('id', id, true))) return { error: err };
    if (!/^[\w-]+$/.test(id)) return { error: 'Identifiant invalide.' };
    var reason = line(d.reason);
    if ((err = check('reason', reason))) return { error: err };
    p = puzzleFields(d);
    if (p.error) return p;
    reason = neutralize(reason);
    return {
      title: neutralize('[Modification] ' + (p.title || 'Problème #' + id) + ' (' + id + ')'),
      body: body([['Identifiant du problème', id]].concat(p.fields, p.tail.slice(0, 2), [['Raison de la modification (optionnel)', reason]], p.tail.slice(2))),
      labels: ['edit-puzzle']
    };
  }
  if (d.kind === 'delete') {
    var ids = line(d.ids || d.id).split(/[\s,]+/).filter(function (s) { return s; }).join(' ');
    if ((err = check('ids', ids, true))) return { error: err };
    if (!/^[\w-]+( [\w-]+)*$/.test(ids)) return { error: 'Identifiant invalide.' };
    var why = line(d.reason);
    if ((err = check('reason', why))) return { error: err };
    return {
      title: '[Suppression] ' + (neutralize(line(d.title).slice(0, LIMITS.title)) || ids),
      body: body([['Identifiant(s) du/des problème(s)', ids], ['Raison (optionnel)', neutralize(why)]]),
      labels: ['delete-puzzle']
    };
  }
  if (d.kind === 'race') {
    // Problèmes activés / désactivés pour la course de problèmes (admin seulement : refusé par api/submit.js)
    var on = idList(d.on), off = idList(d.off);
    if ((err = check('ids', on)) || (err = check('ids', off))) return { error: err };
    if (!on && !off) return { error: 'Aucun problème à activer ou désactiver.' };
    if ((on && !/^[\w-]+( [\w-]+)*$/.test(on)) || (off && !/^[\w-]+( [\w-]+)*$/.test(off))) return { error: 'Identifiant invalide.' };
    var n = (on ? on.split(' ').length : 0) + (off ? off.split(' ').length : 0);
    return {
      title: '[Courses] ' + n + ' problème' + (n > 1 ? 's' : ''),
      body: body([['Activer pour les courses', on], ['Désactiver pour les courses', off]]),
      labels: ['race-puzzle']
    };
  }
  return { error: 'Type de demande inconnu.' };
}
function idList(v) {
  return line(Array.isArray(v) ? v.join(' ') : v).split(/[\s,]+/).filter(function (s) { return s; }).join(' ');
}

module.exports = { buildIssue: buildIssue, LIMITS: LIMITS, neutralize: neutralize };
