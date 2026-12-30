/* Statistiques anonymes : détection du navigateur / système et liste des événements autorisés (identique à celle du
 * serveur, relais/lib/stats.js). ES5, sans DOM ni réseau ; testé sous Node. L'envoi est dans stats.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StatsData = factory();
})(this, function () {
  'use strict';

  var MODES = ['local', 'ai', 'online', 'spectator', 'multi_local', 'multi_online'];
  var VARIANTS = ['classic', '960', 'yalta', 'cross4', 'horde', 'racing', 'koth', 'territory'];
  var REASONS = ['checkmate', 'stalemate', 'insufficient', 'repetition', 'fifty', 'resign', 'timeout', 'agreement', 'multi', 'horde', 'racing', 'hill', 'territory'];
  var GROUPS = ['duo', 'multi', 'race'];
  var EVENTS = {
    app_open: {},
    game_start: { m: MODES, 'var': VARIANTS },
    game_end: { m: MODES, r: REASONS },
    puzzle_open: {},
    puzzle_solved: {},
    online_ok: { role: ['host', 'guest'], g: GROUPS },
    online_error: { k: ['server', 'peer_unavailable', 'webrtc', 'timeout', 'host_lost', 'rejected', 'other'], ph: ['connect', 'game'], g: GROUPS },
    chat_msg: { g: GROUPS }
  };
  var BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'samsung', 'other'];
  var SYSTEMS = ['windows', 'mac', 'linux', 'android', 'ios', 'other'];

  function has(list, v) { return list.indexOf(v) >= 0; }

  // info : { maxTouchPoints } (iPadOS se présente comme un Mac mais a un écran tactile)
  function detect(ua, info) {
    ua = String(ua || '');
    var touch = Number(info && info.maxTouchPoints) || 0, b = 'other', o = 'other';
    if (/iPhone|iPad|iPod/.test(ua)) o = 'ios';
    else if (/Android/.test(ua)) o = 'android';
    else if (/Windows/.test(ua)) o = 'windows';
    else if (/Macintosh|Mac OS X/.test(ua)) o = touch > 1 ? 'ios' : 'mac';
    else if (/CrOS/.test(ua)) o = 'other';
    else if (/Linux|X11/.test(ua)) o = 'linux';
    if (/\bEdg(e|A|iOS)?\//.test(ua)) b = 'edge';
    else if (/\bOPR\/|Opera|OPiOS/.test(ua)) b = 'opera';
    else if (/SamsungBrowser/.test(ua)) b = 'samsung';
    else if (/Firefox\/|FxiOS/.test(ua)) b = 'firefox';
    else if (/Chrome\/|CriOS/.test(ua)) b = 'chrome';
    else if (/Safari\//.test(ua)) b = 'safari';
    return { b: b, o: o };
  }

  // Événement réduit aux propriétés autorisées, ou null s'il ne l'est pas
  function clean(ev) {
    if (!ev || typeof ev !== 'object' || typeof ev.e !== 'string' || !EVENTS.hasOwnProperty(ev.e)) return null;
    var spec = EVENTS[ev.e], out = { e: ev.e }, k;
    for (k in spec) {
      if (!spec.hasOwnProperty(k) || !ev.hasOwnProperty(k)) continue;
      var v = String(ev[k]);
      if (has(spec[k], v)) out[k] = v;
    }
    return out;
  }

  // Type d'erreur réseau déduit du message affiché au joueur (net.js, explain())
  function errorKind(msg) {
    msg = String(msg || '');
    if (/Serveur de mise en relation injoignable/.test(msg)) return 'server';
    if (/Partie introuvable/.test(msg)) return 'peer_unavailable';
    if (/connexion directe a échoué/.test(msg)) return 'webrtc';
    if (/Délai dépassé|ne répond pas/.test(msg)) return 'timeout';
    if (/hôte a quitté|Connexion perdue avec l.hôte/.test(msg)) return 'host_lost';
    return 'other';
  }

  /* ---------- Problème du jour, série quotidienne et statistiques par variante ----------
   * Fonctions pures utilisées par puzzles.js (problème du jour, Puzzle Rush n’en a pas besoin) et
   * records.js (résumé par variante des parties enregistrées). Dates au format « AAAA-MM-JJ ». */

  var START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  function hashSeed(s) {
    var h = 0, i, str = String(s || '');
    for (i = 0; i < str.length; i++) h = ((h * 31) + str.charCodeAt(i)) >>> 0;
    return h;
  }

  // Index du problème du jour dans une liste de taille count (-1 si liste vide).
  function dailyIndex(count, dateStr) {
    if (!count || count < 1) return -1;
    return hashSeed(dateStr) % count;
  }

  // État de série après résolution du problème du jour : même jour = inchangé,
  // hier = +1, jour manqué = repart à 1. best = record de série.
  function nextStreak(state, today, yesterday) {
    state = state || {};
    if (state.last === today) return { last: today, streak: state.streak || 0, best: Math.max(state.best || 0, state.streak || 0) };
    var streak = state.last === yesterday ? (state.streak || 0) + 1 : 1;
    return { last: today, streak: streak, best: Math.max(state.best || 0, streak) };
  }

  // Résumé des parties enregistrées par variante : [{variant,label,total,white,draws,black,unfinished}].
  // Variante absente (anciens enregistrements) : déduite de la position de départ, comme ailleurs dans l’app.
  function variantStats(list) {
    var order = ['classic', '960', '960o', 'horde', 'racing', 'koth', 'territory'];
    var by = {}, out = [];
    function label(v) {
      return { classic: 'Classique', '960': 'Fischer 960', '960o': '960 officiel', horde: 'Horde', racing: 'Sprint des rois', koth: 'Roi au centre', territory: 'Capture de territoire' }[v] || v;
    }
    (list || []).forEach(function (r) {
      var v = r.variant || (r.startFen && String(r.startFen).split(' ')[0] !== START_PLACEMENT ? '960' : 'classic');
      var row = by[v];
      if (!row) row = by[v] = { variant: v, label: label(v), total: 0, white: 0, draws: 0, black: 0, unfinished: 0 };
      row.total++;
      if (r.result === '1-0') row.white++;
      else if (r.result === '0-1') row.black++;
      else if (r.result === '1/2-1/2') row.draws++;
      else row.unfinished++;
    });
    order.forEach(function (v) { if (by[v]) out.push(by[v]); });
    Object.keys(by).sort().forEach(function (v) { if (order.indexOf(v) < 0) out.push(by[v]); });
    return out;
  }

  return { detect: detect, clean: clean, errorKind: errorKind, EVENTS: EVENTS, BROWSERS: BROWSERS, SYSTEMS: SYSTEMS,
    dailyIndex: dailyIndex, nextStreak: nextStreak, variantStats: variantStats };
});
