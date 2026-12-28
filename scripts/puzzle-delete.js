#!/usr/bin/env node
/* Lancé par .github/workflows/puzzle-delete.yml quand une suppression est approuvée (étiquette
 * « delete-approved » sur un ticket « delete-puzzle », ou commentaire-marqueur de Turos14 depuis l’admin).
 * Traite d’un coup tout le lot approuvé en attente (tous types confondus, un seul déploiement) :
 * voir processBatch dans scripts/puzzle-common.js. */
'use strict';
var C = require('./puzzle-common.js');

if (require.main === module) C.processBatch(process.env.ISSUE_NUMBER);
