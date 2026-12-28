#!/usr/bin/env node
/* Lancé par .github/workflows/puzzle-intake.yml quand une demande est approuvée (étiquette
 * « puzzle-approved » sur un ticket « puzzle-pending », ou commentaire-marqueur de Turos14 depuis l’admin).
 * Traite d’un coup tout le lot approuvé en attente (tous types de tickets confondus, un seul commit et un
 * seul déploiement) : voir processBatch dans scripts/puzzle-common.js. */
'use strict';
var C = require('./puzzle-common.js');

if (require.main === module) C.processBatch(process.env.ISSUE_NUMBER);
