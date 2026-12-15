/* Point d'entrée du relais (fonction Vercel, Node 18+) : POST /api/submit depuis l'appli, sans compte GitHub.
 * Crée le ticket GitHub correspondant avec une clé gardée secrète côté serveur (variable GITHUB_TOKEN : jeton
 * « fine-grained » limité au dépôt, permission Issues en lecture/écriture). Configuration : voir relais/README.md.
 * Garde-fous : origine obligatoire et autorisée pour POST (CORS), champ piège anti-robot, limite d'envois par IP
 * + plafond global par jour (lib/limit.js : Redis partagé si configuré, sinon mémoire — approximatif ; le vrai
 * filet reste l'approbation manuelle avant toute publication). */
'use strict';
var buildIssue = require('../lib/ticket.js').buildIssue;
var limit = require('../lib/limit.js');

var REPO = process.env.GITHUB_REPO || 'Turos14/chess';
var ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://turos14.github.io').split(',').map(function (s) { return s.trim(); });
var memory = limit.createMemory();   // repli si Redis n'est pas configuré ou injoignable
function limiter() { return limit.create({ env: process.env, memory: memory }); }
// Sur Vercel, x-forwarded-for est posé par la plateforme : la première valeur est l'adresse du visiteur.
function clientIp(req) { return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'inconnue'; }

function githubHeaders() {
  return {
    Authorization: 'Bearer ' + process.env.GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'echecs-relais',
    'Content-Type': 'application/json'
  };
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

module.exports = async function handler(req, res) {
  var origin = req.headers.origin || '';
  if (ORIGINS.indexOf(origin) >= 0 || ORIGINS.indexOf('*') >= 0) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  } else if (origin) {
    return send(res, 403, { error: 'Origine non autorisée.' });
  }
  // Un POST sans en-tête Origin (curl, script…) n'est pas un visiteur de l'appli : refusé.
  if (req.method === 'POST' && !origin) return send(res, 403, { error: 'Origine manquante.' });
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method === 'GET') {
    // Diagnostic sans rien créer : GET /api/submit?check=1 teste la clé GitHub en lecture sur le dépôt
    // (401 = clé invalide ou expirée, 404 = clé sans accès au dépôt). La clé elle-même n'est jamais renvoyée.
    if (!/[?&]check=1\b/.test(req.url || '')) return send(res, 200, { ok: true, service: 'relais des problèmes' });
    // Même type de limite par IP que l'envoi (plus stricte) : le diagnostic consomme le quota de l'API du jeton.
    var cl = await limiter().check('check', clientIp(req));
    if (!cl.ok) return send(res, 429, { error: 'Trop de diagnostics, réessaie dans quelques minutes.' });
    if (!process.env.GITHUB_TOKEN) return send(res, 200, { ok: false, token: 'absent' });
    try {
      var c = await fetch('https://api.github.com/repos/' + REPO + '/issues?per_page=1', { headers: githubHeaders() });
      // Test d'écriture sans rien créer : un ticket au titre vide est refusé par GitHub — 422 (invalide) si la clé
      // a le droit d'écrire, 403 si elle ne l'a pas (le contrôle des droits passe avant la validation).
      var w = await fetch('https://api.github.com/repos/' + REPO + '/issues', { method: 'POST', headers: githubHeaders(), body: JSON.stringify({ title: '' }) });
      return send(res, 200, {
        ok: c.ok && w.status === 422, repo: REPO, lecture: c.status, ecriture: w.status === 422 ? 'autorisée' : w.status,
        droitsAttendus: w.headers.get('x-accepted-github-permissions') || undefined, origins: ORIGINS
      });
    } catch (e) { return send(res, 200, { ok: false, github: 'injoignable' }); }
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée.' });
  if (!process.env.GITHUB_TOKEN) return send(res, 500, { error: 'Relais mal configuré (GITHUB_TOKEN manquant).' });

  var data = req.body;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { data = null; } }
  if (!data || typeof data !== 'object') return send(res, 400, { error: 'Demande illisible.' });
  if (data.website) return send(res, 200, { ok: true });   // champ piège rempli : robot, on ignore en silence

  // Activer / désactiver des problèmes pour les courses : réservé à l'admin (api/admin.js, action publish).
  if (data.kind === 'race') return send(res, 403, { error: 'Demande réservée à l’administration.' });
  // Validation d'abord : une demande invalide ne crée rien et ne consomme pas le plafond global.
  var issue = buildIssue(data);
  if (issue.error) return send(res, 400, { error: issue.error });

  var lim = await limiter().check('submit', clientIp(req));
  if (!lim.ok) {
    return send(res, 429, { error: lim.scope === 'day' ? 'Trop de propositions aujourd’hui, réessaie demain.' : 'Trop d’envois, réessaie dans quelques minutes.' });
  }

  var r;
  try {
    r = await fetch('https://api.github.com/repos/' + REPO + '/issues', {
      method: 'POST',
      headers: githubHeaders(),
      body: JSON.stringify({ title: issue.title, body: issue.body, labels: issue.labels })
    });
  } catch (e) {
    return send(res, 502, { error: 'GitHub injoignable, réessaie plus tard.' });
  }
  if (!r.ok) {
    var detail = '';
    try { detail = (await r.json()).message || ''; } catch (e) { /* ignore */ }
    console.error('GitHub a refusé la création du ticket', r.status, detail);
    return send(res, 502, { error: 'GitHub a refusé la demande (HTTP ' + r.status + (detail ? ' : ' + detail : '') + ').' });
  }
  var created = await r.json();
  // GitHub ignore sans erreur les étiquettes passées à la création quand la clé n'a que le droit « Issues »
  // (constaté avec une clé « fine-grained ») : on les ajoute donc ensuite par la route dédiée, qui l'accepte.
  // Sans étiquette, le ticket n'entrerait dans aucun circuit d'approbation (voir .github/workflows/).
  var have = (created.labels || []).map(function (l) { return l.name; });
  var missing = issue.labels.filter(function (l) { return have.indexOf(l) < 0; });
  if (missing.length) {
    try {
      var lr = await fetch('https://api.github.com/repos/' + REPO + '/issues/' + created.number + '/labels', {
        method: 'POST', headers: githubHeaders(), body: JSON.stringify({ labels: missing })
      });
      if (!lr.ok) console.error('Étiquettes non ajoutées au ticket #' + created.number, lr.status, await lr.text());
    } catch (e) { console.error('Étiquettes non ajoutées au ticket #' + created.number, e.message); }
  }
  return send(res, 200, { ok: true, number: created.number, url: created.html_url });
};
