#!/usr/bin/env node
/* Lancé par .github/workflows/puzzle-race.yml quand un changement « Courses » est approuvé (ticket
 * « race-puzzle » approuvé par l’admin du relais, ou étiquette « race-approved » posée à la main) :
 * active ou désactive des problèmes pour la course de problèmes. Traite d’un coup tout le lot approuvé
 * en attente (tous types confondus, un seul déploiement) : voir processBatch dans
 * scripts/puzzle-common.js. Un problème désactivé porte `race: false` dans public/data/puzzles.json ;
 * activé = champ absent (par défaut, tous les problèmes sont dans les courses). */
'use strict';
var C = require('./puzzle-common.js');

if (require.main === module) C.processBatch(process.env.ISSUE_NUMBER);

module.exports = { apply: C.applyRace };
