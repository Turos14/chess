/* Arbre de solution d'un problème : coups avec branches et sous-branches. ES5, sans DOM ; testé sous Node et utilisé par
 * l'appli (puzzles.js, race.js), l'Action GitHub (scripts/puzzle-common.js) et l'admin.
 *
 * Écriture texte (champ « Solution » des tickets, champ `variations` de puzzles.json) : coups UCI séparés par des espaces,
 * une parenthèse ouvre une alternative au coup qui la précède, comme en PGN, et peut elle-même contenir des parenthèses :
 *   « d1h5 g7g6 (g8f6 h5f7) h5f7 » = 1. Dh5, puis g6 ou Cf6 (sous-branche), chacun suivi de sa suite.
 * Au trait du joueur, toutes les branches sont des bonnes réponses ; au trait de l'adversaire, ce sont ses défenses
 * possibles (l'appli en choisit une). Ligne principale = première branche à chaque coup (champ `solution`).
 * Nœud : { m: 'e2e4' (absent à la racine), c: [enfants] }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PuzzleTree = factory();
})(this, function () {
  'use strict';

  var MAX_NODES = 300, MAX_TEXT = 2000;
  var UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

  function node(m) { return { m: m, c: [] }; }

  // Ajoute (ou retrouve) l'enfant m de parent
  function child(parent, m) {
    for (var i = 0; i < parent.c.length; i++) if (parent.c[i].m === m) return parent.c[i];
    var n = node(m);
    parent.c.push(n);
    return n;
  }

  // Texte → { tree } ou { error }
  function parse(text) {
    text = String(text == null ? '' : text);
    if (text.length > MAX_TEXT) return { error: 'Solution trop longue (' + MAX_TEXT + ' caractères maximum).' };
    var tokens = text.replace(/([()])/g, ' $1 ').replace(/^\s+|\s+$/g, '').split(/\s+/).filter(function (t) { return t; });
    var rootN = node(null), parent = rootN, prevParent = null, stack = [], count = 0, i, t;
    for (i = 0; i < tokens.length; i++) {
      t = tokens[i];
      if (t === '(') {
        if (!prevParent) return { error: 'Parenthèse mal placée : une branche doit suivre le coup qu’elle remplace.' };
        stack.push({ parent: parent, prevParent: prevParent, start: i });
        parent = prevParent; prevParent = null;
      } else if (t === ')') {
        var s = stack.pop();
        if (!s) return { error: 'Parenthèse fermante en trop.' };
        if (s.start === i - 1) return { error: 'Branche vide « () ».' };
        parent = s.parent; prevParent = s.prevParent;
      } else {
        t = t.toLowerCase();
        if (!UCI_RE.test(t)) return { error: 'Coup illisible : « ' + tokens[i] + ' » (format attendu : e2e4, ou e7e8q pour une promotion).' };
        var n = child(parent, t);
        if (++count > MAX_NODES) return { error: 'Trop de coups (' + MAX_NODES + ' maximum).' };
        prevParent = parent; parent = n;
      }
    }
    if (stack.length) return { error: 'Parenthèse non fermée.' };
    if (!rootN.c.length) return { error: 'Indique au moins un coup de solution.' };
    return { tree: rootN };
  }

  // Arbre → texte (ligne principale, puis ses alternatives entre parenthèses, puis la suite)
  function seq(n) {
    if (!n.c.length) return '';
    var main = n.c[0], out = [main.m], i;
    for (i = 1; i < n.c.length; i++) out.push('(' + join(n.c[i].m, seq(n.c[i])) + ')');
    var rest = seq(main);
    if (rest) out.push(rest);
    return out.join(' ');
  }
  function join(a, b) { return b ? a + ' ' + b : a; }
  function toText(tree) { return seq(tree); }

  function fromLine(list) {
    var r = node(null), p = r;
    (list || []).forEach(function (m) { p = child(p, String(m).toLowerCase()); });
    return r;
  }

  function mainLine(tree) {
    var out = [], n = tree;
    while (n.c.length) { n = n.c[0]; out.push(n.m); }
    return out;
  }

  function size(tree) {
    var k = 0;
    (function walk(n) { n.c.forEach(function (c) { k++; walk(c); }); })(tree);
    return k;
  }

  function branched(tree) {
    var b = false;
    (function walk(n) { if (n.c.length > 1) b = true; n.c.forEach(walk); })(tree);
    return b;
  }

  // Arbre d'un problème de puzzles.json : `variations` si présent et lisible, sinon la ligne `solution`
  function fromPuzzle(p) {
    if (p && typeof p.variations === 'string') {
      var r = parse(p.variations);
      if (r.tree) return r.tree;
    }
    return fromLine(p && p.solution);
  }

  function split(u) { return { from: u.slice(0, 2), to: u.slice(2, 4), promo: u.length > 4 ? u.charAt(4) : null }; }

  // Vérifie chaque coup avec le moteur (Chess = chess.js). null si tout est légal, sinon un message.
  function validate(fen, tree, Chess) {
    var g;
    try { g = new Chess.Game(fen); } catch (e) { return 'FEN invalide : ' + e.message; }
    if (!tree || !tree.c.length) return 'Indique au moins un coup de solution.';
    if (size(tree) > MAX_NODES) return 'Trop de coups (' + MAX_NODES + ' maximum).';
    var err = null;
    (function walk(n, path) {
      for (var i = 0; i < n.c.length && !err; i++) {
        var c = n.c[i], m = split(c.m), rec = null;
        try { rec = g.move(m.from, m.to, m.promo); } catch (e) { rec = null; }
        var where = path.concat([c.m]).join(' ');
        if (!rec) { err = 'Coup illégal : « ' + c.m + ' » (après : ' + (path.length ? path.join(' ') : 'position de départ') + ').'; return; }
        if (rec.from + rec.to + (rec.promo || '') !== c.m && !(c.m.length === 4 && rec.promo === 'q' && rec.from + rec.to === c.m)) {
          err = 'Coup ambigu : « ' + where + ' ».'; g.undo(); return;
        }
        walk(c, path.concat([c.m]));
        g.undo();
      }
    })(tree, []);
    return err;
  }

  // Enfant de n correspondant au coup joué (from/to en noms de cases, promo minuscule ou null), ou null
  function find(n, from, to, promo) {
    for (var i = 0; i < n.c.length; i++) {
      var m = split(n.c[i].m);
      if (m.from === from && m.to === to && (!m.promo || m.promo === (promo || 'q'))) return n.c[i];
    }
    return null;
  }

  // Copie profonde (l'éditeur modifie son arbre sans toucher à celui du problème)
  function clone(n) { return { m: n.m, c: n.c.map(clone) }; }

  return {
    parse: parse, toText: toText, fromLine: fromLine, fromPuzzle: fromPuzzle, mainLine: mainLine, size: size,
    branched: branched, validate: validate, find: find, split: split, clone: clone, child: child,
    MAX_NODES: MAX_NODES, MAX_TEXT: MAX_TEXT
  };
});
