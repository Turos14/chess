/* Sauvegarde complète de l’appareil : format d’export/import des données locales
 * (parties enregistrées, classement Elo, aide-mémoire, problèmes résolus, réglages…).
 * Module pur (ES5, sans DOM ni stockage), testé sous Node ; la lecture/écriture dans
 * localStorage et l’interface sont dans rules.js. Les clés de session en ligne
 * (identifiant d’appareil, parties en cours) ne sont jamais exportées. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SaveData = factory();
})(this, function () {
  'use strict';

  var EXCLUDED = { cid: 1, 'online-session': 1, 'race-session': 1, 'multi-session': 1 };

  // entries : objet { clé sans préfixe « chess. » : valeur déjà parsée }. Retourne l’objet à écrire.
  function buildSave(entries, now) {
    var data = {}, k;
    for (k in entries) if (Object.prototype.hasOwnProperty.call(entries, k) && !EXCLUDED[k]) data[k] = entries[k];
    return { app: 'echecs-sauvegarde', version: 1, exportedAt: now == null ? new Date().getTime() : now, data: data };
  }

  // Relit un texte de sauvegarde : { data } (clés filtrées) ou { error }.
  function parseSave(text) {
    var obj;
    try { obj = JSON.parse(String(text || '')); } catch (e) { return { error: 'Fichier illisible (JSON invalide).' }; }
    if (!obj || typeof obj !== 'object' || obj.app !== 'echecs-sauvegarde' || !obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      return { error: 'Format de sauvegarde inconnu.' };
    }
    var data = {}, k;
    for (k in obj.data) {
      if (!Object.prototype.hasOwnProperty.call(obj.data, k) || EXCLUDED[k] || !/^[A-Za-z0-9_-]+$/.test(k)) continue;
      data[k] = obj.data[k];
    }
    return { data: data };
  }

  return { buildSave: buildSave, parseSave: parseSave, EXCLUDED: EXCLUDED };
});
