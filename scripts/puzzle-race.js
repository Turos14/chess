#!/usr/bin/env node
/* Lancé par .github/workflows/puzzle-race.yml quand l'admin du relais publie un changement « Courses » (ticket
 * `race-puzzle`, approuvé automatiquement par un commentaire de Turos14, ou étiquette `race-approved` posée à la main) :
 * active ou désactive des problèmes pour la course de problèmes. Un problème désactivé porte `race: false` dans
 * public/data/puzzles.json ; activé = champ absent (valeur par défaut : tous les problèmes sont dans les courses). */
'use strict';
var C = require('./puzzle-common.js');

var issueNumber = process.env.ISSUE_NUMBER;
var body = process.env.ISSUE_BODY || '';

function ids(label) { return C.field(body, label).split(/[\s,]+/).filter(function (s) { return s; }); }
var on = ids('Activer pour les courses'), off = ids('Désactiver pour les courses');

// Applique le changement à la liste ; retourne { changed: [ids], notFound: [ids] } (fonction pure, testée).
function apply(list, on, off) {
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

if (require.main === module) {
  if (!on.length && !off.length) {
    C.comment(issueNumber, '❌ Aucun identifiant à activer ou désactiver (ou champs illisibles).');
    process.exit(0);
  }
  var list = C.loadList();
  var r = apply(list, on, off);
  var published = r.changed.length && C.publish(list, 'Courses : ' + (on.length ? 'active ' + on.join(', ') : '') +
    (on.length && off.length ? ' ; ' : '') + (off.length ? 'désactive ' + off.join(', ') : '') + ' (#' + issueNumber + ')');
  var msg = '';
  if (on.length) msg += '✅ Activé(s) pour les courses : ' + on.filter(function (i) { return r.notFound.indexOf(i) < 0; }).map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  if (off.length) msg += '🚫 Désactivé(s) pour les courses : ' + off.filter(function (i) { return r.notFound.indexOf(i) < 0; }).map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  if (r.notFound.length) msg += '\n⚠️ Introuvable(s) : ' + r.notFound.map(function (i) { return '`' + i + '`'; }).join(', ') + '\n';
  msg += published ? '\nVisible sur le site d’ici une minute.' : '\nAucun changement à publier.';
  C.comment(issueNumber, msg);
  C.sh('gh issue close ' + issueNumber);
}

module.exports = { apply: apply };
