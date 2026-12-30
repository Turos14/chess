/* Base de parties pour l’IA « imitation » : fréquences des coups joués dans les parties de cet appareil
 * (journal automatique « gamebook » alimenté par gameview.js à chaque partie jouée, enregistrée ou non,
 * plus les parties enregistrées), par variante et par position. Module pur (ES5, sans DOM ni stockage),
 * testé sous Node ; l’usage en partie (tirage, repli moteur) est dans ai.js.
 *
 * build(records) rejoue chaque enregistrement avec le vrai moteur (chess.js) et compte, pour chaque position
 * (les 4 premiers champs de la FEN : placement, trait, roque, en passant — pas les compteurs), les coups
 * joués au format UCI. pick() tire ensuite un coup légal pondéré par ces fréquences (90 % des cas) ou
 * demande le coup du moteur (10 %, ou position inconnue de la base). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chess.js'));
  else root.GameBook = factory(root.Chess);
})(this, function (Chess) {
  'use strict';

  var START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  function keyOfFen(fen) {
    return String(fen || '').split(/\s+/).slice(0, 4).join(' ');
  }

  // Code de variante d’un enregistrement (même déduction que records.js / statsdata.js).
  function variantOfRecord(rec) {
    var v = rec && rec.variant;
    if (v === 'horde' || v === 'racing' || v === 'koth' || v === 'territory' || v === '960o' || v === '960') return v;
    if (rec && !rec.partial && rec.startFen && String(rec.startFen).split(' ')[0] !== START_PLACEMENT) return '960';
    return 'classic';
  }
  function engineVariant(v) { return (v === 'horde' || v === 'racing' || v === 'koth' || v === 'territory') ? v : null; }

  function build(records) {
    var byVariant = {}, games = 0, positions = 0;
    (records || []).forEach(function (rec) {
      if (!rec || !Array.isArray(rec.moves)) return;
      var v = variantOfRecord(rec);
      var g = null;
      try { g = Chess.replay(rec.startFen || null, rec.moves, engineVariant(v)); } catch (e) { return; }
      if (!g) return;
      games++;
      var table = byVariant[v] || (byVariant[v] = {});
      for (var i = 0; i < g.history.length; i++) {
        var key = keyOfFen(g.fens[i]);
        var uci = g.history[i].from + g.history[i].to + (g.history[i].promo || '');
        var cell = table[key] || (table[key] = {});
        if (!cell[uci]) { cell[uci] = 0; positions++; }
        cell[uci]++;
      }
    });
    return { byVariant: byVariant, games: games, positions: positions };
  }

  // Choix d’un coup : rand() -> [0,1). Retourne {source:'book', uci} ou {source:'engine'}.
  // legalUcis : coups légaux dans la position (chaînes UCI) — seuls ceux-là peuvent être tirés de la base.
  function pick(book, variant, fen, legalUcis, rand) {
    var r = (rand || Math.random)();
    if (r < 0.10) return { source: 'engine' };                       // 10 % : coup du moteur
    var table = book && book.byVariant && book.byVariant[variant];
    var cell = table && table[keyOfFen(fen)];
    if (!cell) return { source: 'engine' };                          // position inconnue de la base
    var legal = {}, i;
    (legalUcis || []).forEach(function (u) { legal[u] = true; });
    var ucis = Object.keys(cell).filter(function (u) { return legal[u] && cell[u] > 0; }).sort();
    if (!ucis.length) return { source: 'engine' };                   // aucun coup de la base n’est légal ici
    var total = 0;
    ucis.forEach(function (u) { total += cell[u]; });
    var x = (rand || Math.random)() * total;
    for (i = 0; i < ucis.length; i++) {
      x -= cell[ucis[i]];
      if (x < 0) return { source: 'book', uci: ucis[i] };
    }
    return { source: 'book', uci: ucis[ucis.length - 1] };
  }

  return { build: build, pick: pick, keyOfFen: keyOfFen, variantOfRecord: variantOfRecord };
});
