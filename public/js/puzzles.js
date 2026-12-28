/* Problèmes d'échecs : liste publique partagée (public/data/puzzles.json), ajoutée par n'importe qui via
 * une demande envoyée au relais (dossier relais/, voir RELAY_URL) : toute proposition, modification ou suppression
 * passe par lui, jamais par un ticket GitHub ouvert depuis l'appli. Elle est modérée par Turos14 dans l'appli
 * admin, puis publiée automatiquement par l'Action GitHub (qui revalide avec ce même moteur chess.js et committe
 * le JSON) — visible de tout le monde après republication du site (~1 min). L'appli reste 100 % statique.
 *
 * Format d'un problème : {id, fen, solution:[coups UCI...], title, author, category, difficulty, description,
 * addedAt, editedAt}. `fen`
 * est la position où le joueur qui doit trouver le coup a le trait. `solution` alterne : le coup à trouver, puis
 * la réponse forcée de l'adversaire (rejouée automatiquement), etc. — ex: ["d1h5","g7g6","h5f7"] (1 coup à
 * trouver, 1 réponse, 1 coup à trouver). Un problème peut aussi n'avoir qu'un seul coup (mat en 1, ou simple
 * tactique). `category` (optionnel : texte libre choisi par le créateur, ou liste de textes pour classer un
 * problème dans plusieurs onglets) et `difficulty` (optionnel, un de DIFFICULTIES) servent uniquement de filtres
 * côté client — aucune incidence sur la résolution. */
(function () {
  'use strict';
  var P = {};
  var DESCRIPTION_MAX = 1000;   // même limite que scripts/puzzle-common.js
  // Relais (dossier relais/ du dépôt, hébergé à part) : seul canal pour proposer / modifier / supprimer un problème,
  // sans compte GitHub, après modération par Turos14. window.PUZZLE_RELAY permet de le remplacer (tests).
  var RELAY_URL = window.PUZZLE_RELAY || 'https://chess-relais.vercel.app/api/submit';
  var DIFFICULTIES = ['facile', 'moyen', 'difficile'];
  var DIFF_LABEL = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' };
  var allPuzzles = null, visiblePuzzles = null;
  var filterCategory = 'all', filterDifficulty = 'all', diffFilterSeg = null, searchText = '', searchIn = null;

  function solvedIds() { return U.store.get('puzzlesSolved', []); }
  function markSolved(id) {
    var list = solvedIds();
    if (list.indexOf(id) < 0) { list.push(id); U.store.set('puzzlesSolved', list); }
  }

  /* ---------- Problème du jour et série quotidienne ---------- */
  // Le problème du jour est tiré de façon déterministe de la liste complète (StatsData.dailyIndex) ;
  // la série ({last, streak, best}) est mise à jour à la première résolution du jour.
  function fmtDay(d) { var p2 = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function todayStr() { return fmtDay(new Date()); }
  function yesterdayStr() { var d = new Date(); d.setDate(d.getDate() - 1); return fmtDay(d); }
  function dailyState() { return U.store.get('daily', { last: null, streak: 0, best: 0 }); }
  function markDailySolved() {
    var st = StatsData.nextStreak(dailyState(), todayStr(), yesterdayStr());
    U.store.set('daily', st);
    return st;
  }
  function renderDaily() {
    var box = U.$('pz-daily');
    if (!box) return;
    U.clear(box);
    if (!allPuzzles || !allPuzzles.length) { box.style.display = 'none'; return; }
    var idx = StatsData.dailyIndex(allPuzzles.length, todayStr());
    var p = idx >= 0 ? allPuzzles[idx] : null;
    if (!p) { box.style.display = 'none'; return; }
    box.style.display = '';
    var st = dailyState(), doneToday = st.last === todayStr();
    var item = U.el('div', 'item'), main = U.el('div', 'main');
    main.appendChild(U.el('div', 'ititle', (doneToday ? '✓ ' : '') + 'Problème du jour — ' + (p.title || ('Problème #' + p.id))));
    var bits = [];
    if (p.difficulty) bits.push(DIFF_LABEL[p.difficulty]);
    bits.push('Série : ' + (st.streak || 0) + ' jour(s)' + (st.best > 1 ? ' (record ' + st.best + ')' : ''));
    if (doneToday) bits.push('résolu aujourd’hui');
    main.appendChild(U.el('div', 'isub', bits.join(' · ')));
    U.on(main, 'click', function () { openPuzzle(p, true); });
    item.appendChild(main);
    item.appendChild(U.button(doneToday ? 'Revoir' : 'Ouvrir', 'btn small primary', function () { openPuzzle(p, true); }));
    box.appendChild(item);
  }

  /* ---------- Validation (identique à ce que vérifie l'Action GitHub côté serveur) ---------- */
  // Retourne null si valide, sinon un message d'erreur.
  // Solution avec branches possibles (« d1h5 g7g6 (g8f6 h5f7) h5f7 », voir puzzletree.js).
  function validatePuzzle(fen, solutionRaw) {
    if (!fen || !fen.replace(/^\s+|\s+$/g, '')) return 'FEN manquante.';
    var r = PuzzleTree.parse(solutionRaw);
    if (r.error) return r.error;
    return PuzzleTree.validate(fen, r.tree, Chess);
  }

  /* ---------- Arbre de coups affiché en notation (SAN), branches entre parenthèses ---------- */
  // opts : {fen, tree, cur (nœud en surbrillance), onPick(path) (coups cliquables si fourni)}. Remplit box.
  function renderTree(box, opts) {
    U.clear(box);
    var g;
    try { g = new Chess.Game(opts.fen); } catch (e) { return; }
    var fp = opts.fen.split(' '), startTurn = fp[1] === 'b' ? 'b' : 'w', startFull = parseInt(fp[5], 10) || 1;
    function label(ply, force) {
      var white = (startTurn === 'w') === (ply % 2 === 0);
      var num = startFull + Math.floor((ply + (startTurn === 'b' ? 1 : 0)) / 2);
      return white ? num + '.' : (force ? num + '…' : '');
    }
    function moveEl(n, path, ply, force) {
      var u = PuzzleTree.split(n.m), rec = g.move(u.from, u.to, u.promo);
      var lb = label(ply, force);
      if (lb) box.appendChild(U.el('span', 'mnum', lb + ' '));
      var sp = U.el('span', 'mv' + (n === opts.cur ? ' cur' : ''), rec ? rec.san : n.m);
      if (opts.onPick) { var pth = path.concat([n]); U.on(sp, 'click', function () { opts.onPick(pth); }); }
      box.appendChild(sp);
      box.appendChild(document.createTextNode(' '));
      return !!rec;
    }
    // Suite à partir de n (déjà joué) : coup principal, ses alternatives entre parenthèses, puis la continuation
    function line(n, path, ply, force) {
      if (!n.c.length) return;
      var main = n.c[0], i;
      var ok = moveEl(main, path, ply, force);
      for (i = 1; i < n.c.length; i++) {
        if (ok) g.undo();
        box.appendChild(U.el('span', 'mpar', '('));
        var ok2 = moveEl(n.c[i], path, ply, true);
        line(n.c[i], path.concat([n.c[i]]), ply + 1, false);
        if (ok2) g.undo();
        if (box.lastChild && box.lastChild.nodeType === 3) box.removeChild(box.lastChild);   // pas d'espace avant « ) »
        box.appendChild(U.el('span', 'mpar', ')'));
        box.appendChild(document.createTextNode(' '));
        ok = !!g.move(PuzzleTree.split(main.m).from, PuzzleTree.split(main.m).to, PuzzleTree.split(main.m).promo);
      }
      line(main, path.concat([main]), ply + 1, n.c.length > 1);
      if (ok) g.undo();
    }
    line(opts.tree, [], 0, true);
  }

  /* ---------- Chargement ---------- */
  function loadPuzzles(cb) {
    // Anti-cache volontairement agressif ici (horodatage, pas juste ?v=N) : contrairement au code, la liste
    // de problèmes change sans déploiement (dès qu'une Action GitHub committe un nouveau problème), donc la
    // convention "?v=N à incrémenter manuellement" ne suffit pas pour ces données.
    U.ajax('GET', 'data/puzzles.json?t=' + new Date().getTime(), null, function (err, list) {
      if (err || !list) { cb(err || { message: 'réponse invalide' }); return; }
      cb(null, list);
    });
  }

  /* ---------- Écran liste (avec onglets de catégorie + filtre de niveau) ---------- */
  // Catégories d'un problème, nettoyées : `category` peut être un texte ou une liste de textes.
  function categoriesOf(p) {
    var raw = p.category == null ? [] : (Object.prototype.toString.call(p.category) === '[object Array]' ? p.category : [p.category]);
    var out = [];
    raw.forEach(function (c) {
      c = String(c == null ? '' : c).replace(/^\s+|\s+$/g, '');
      if (c) out.push(c);
    });
    return out;
  }

  // Texte comparable pour la recherche : minuscules, sans accents (normalize absent des vieux navigateurs :
  // on se contente alors des minuscules).
  function fold(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s;
  }

  function matchesSearch(p) {
    var words = fold(searchText).split(/\s+/).filter(function (w) { return w; });
    if (!words.length) return true;
    var hay = fold([p.title || '', p.author || '', p.id || '', p.difficulty ? DIFF_LABEL[p.difficulty] : '', p.description || ''].concat(categoriesOf(p)).join(' '));
    for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
    return true;
  }

  // Catégories distinctes présentes dans la liste, triées, dédupliquées insensible à la casse (garde la 1ère
  // casse rencontrée pour l'affichage) — ce sont elles qui deviennent les onglets, aucune liste figée à l'avance.
  function computeCategories(list) {
    var seen = {}, out = [];
    list.forEach(function (p) {
      categoriesOf(p).forEach(function (c) {
        var key = c.toLowerCase();
        if (!seen[key]) { seen[key] = true; out.push(c); }
      });
    });
    out.sort(function (a, b) { return a.localeCompare ? a.localeCompare(b, 'fr') : (a < b ? -1 : a > b ? 1 : 0); });
    return out;
  }

  function applyFilters() {
    visiblePuzzles = (allPuzzles || []).filter(function (p) {
      if (filterCategory !== 'all' && categoriesOf(p).map(function (c) { return c.toLowerCase(); }).indexOf(filterCategory) < 0) return false;
      if (filterDifficulty !== 'all' && (p.difficulty || '') !== filterDifficulty) return false;
      return matchesSearch(p);
    });
  }

  function renderFilterBar() {
    var catBox = U.$('pz-categories');
    U.clear(catBox);
    var cats = computeCategories(allPuzzles || []);
    // Si la catégorie actuellement filtrée a disparu (ses problèmes ont tous été supprimés), repart de "Tous"
    // plutôt que de rester bloqué sur une liste vide sans onglet pour en sortir.
    if (filterCategory !== 'all' && cats.map(function (c) { return c.toLowerCase(); }).indexOf(filterCategory) < 0) {
      filterCategory = 'all';
    }
    catBox.style.display = cats.length ? '' : 'none';
    function catBtn(label, key) {
      var b = U.button(label, 'chip' + (filterCategory === key ? ' on' : ''), function () {
        filterCategory = key;
        renderFilterBar();
        applyFilters();
        renderItems();
      });
      return b;
    }
    if (cats.length) catBox.appendChild(catBtn('Tous', 'all'));
    cats.forEach(function (c) { catBox.appendChild(catBtn(c, c.toLowerCase())); });

    var diffOptions = [{ v: 'all', label: 'Tous niveaux' }];
    DIFFICULTIES.forEach(function (d) { diffOptions.push({ v: d, label: DIFF_LABEL[d] }); });
    diffFilterSeg = U.segmented(U.$('pz-difficulty'), diffOptions, filterDifficulty, function (v) {
      filterDifficulty = v;
      applyFilters();
      renderItems();
    });

    if (!searchIn) {
      searchIn = U.$('pz-search');
      var onSearch = function () {
        if (searchIn.value === searchText) return;
        searchText = searchIn.value;
        applyFilters();
        renderItems();
      };
      U.on(searchIn, 'input', onSearch);
      U.on(searchIn, 'keyup', onSearch);   // anciens navigateurs sans évènement « input » fiable
    }
    searchIn.value = searchText;
  }

  function renderItems() {
    var box = U.$('pz-list');
    U.clear(box);
    if (!allPuzzles.length) {
      box.appendChild(U.el('p', 'hint center', 'Aucun problème pour l’instant. Sois le premier à en proposer un !'));
      return;
    }
    if (!visiblePuzzles.length) {
      box.appendChild(U.el('p', 'hint center', searchText.replace(/\s+/g, '') ? 'Aucun problème ne correspond à cette recherche.' : 'Aucun problème ne correspond à ces filtres.'));
      return;
    }
    var solved = solvedIds();
    visiblePuzzles.forEach(function (p) {
      var item = U.el('div', 'item');
      var main = U.el('div', 'main');
      main.appendChild(U.el('div', 'ititle', (solved.indexOf(p.id) >= 0 ? '✓ ' : '') + (p.title || ('Problème #' + p.id))));
      var nMoves = p.solution ? Math.ceil(p.solution.length / 2) : 0;
      var bits = [(p.author ? 'par ' + p.author : 'anonyme'), nMoves + ' coup' + (nMoves > 1 ? 's' : '') + ' à trouver' + (p.variations ? ' (avec branches)' : '')];
      if (p.difficulty) bits.push(DIFF_LABEL[p.difficulty]);
      if (categoriesOf(p).length) bits.push(categoriesOf(p).join(', '));
      main.appendChild(U.el('div', 'isub', bits.join(' · ')));
      U.on(main, 'click', function () { P.open(p); });
      item.appendChild(main);
      item.appendChild(U.button('Modif.', 'btn small', function () { P.openEditor(p); }));
      item.appendChild(U.button('Suppr.', 'btn small danger', function () { requestDeletion(p); }));
      box.appendChild(item);
    });
  }

  P.renderList = function () {
    var box = U.$('pz-list'), status = U.$('pz-status');
    U.clear(box);
    status.textContent = 'Chargement…';
    loadPuzzles(function (err, list) {
      if (!U.hasClass(U.$('scr-puzzles'), 'active')) return;   // l'utilisateur est reparti entre-temps
      if (err) { status.textContent = 'Impossible de charger les problèmes (' + err.message + ').'; return; }
      status.textContent = '';
      allPuzzles = list;
      renderDaily();
      renderFilterBar();
      applyFilters();
      renderItems();
    });
  };

  /* ---------- Écran résolution ---------- */
  // sv : {puzzle, tree (arbre de solution), node (nœud atteint), game, sel, state, orient}
  var sv = null, boardInst = null;
  var revealTimer = null, flashTimer = null;

  function stopTimers() {
    clearInterval(revealTimer); revealTimer = null;
    clearTimeout(flashTimer); flashTimer = null;
  }

  function openPuzzle(p, isDaily) {
    stopTimers();
    var tree = PuzzleTree.fromPuzzle(p);
    sv = { puzzle: p, tree: tree, node: tree, game: Chess.replay(p.fen, []), sel: -1, state: 'playing', orient: null, daily: !!isDaily };
    if (!sv.game) { U.toast('Problème illisible.'); return; }
    sv.orient = sv.game.turn();
    Stats.track('puzzle_open');
    if (!boardInst) { boardInst = new Board(U.$('pzs-board')); boardInst.onSquare = onSolveSquare; }
    sv.board = boardInst;
    U.$('pzs-title').textContent = p.title || ('Problème #' + p.id);
    var infoBits = [(p.author ? 'Proposé par ' + p.author : 'Anonyme'), 'trouve le coup des ' + (sv.orient === 'w' ? 'Blancs' : 'Noirs') + '.'];
    if (p.difficulty) infoBits.push(DIFF_LABEL[p.difficulty]);
    if (categoriesOf(p).length) infoBits.push(categoriesOf(p).join(', '));
    if (PuzzleTree.branched(tree)) infoBits.push('plusieurs suites possibles');
    U.$('pzs-info').textContent = infoBits.join(' · ');
    var desc = U.$('pzs-desc');
    desc.textContent = p.description || '';
    desc.style.display = p.description ? '' : 'none';
    U.$('pzs-tree').style.display = 'none';
    App.show('puzzle-solve');
    layoutSolve();
    renderSolve();
  }

  P.open = function (p) { openPuzzle(p); };

  function done() { return !sv.node.c.length; }

  function renderSolve() {
    if (!sv) return;
    var g = sv.game, last = g.lastMove();
    var check = -1;
    if (last && /[+#]$/.test(last.san)) {
      var board = g.board();
      for (var s = 0; s < 64; s++) if (board[s] === g.turn() + 'K') check = s;
    }
    var targets = (sv.state === 'playing' && sv.sel >= 0) ? g.targets(sv.sel) : [];
    sv.board.render({
      board: g.board(), orient: sv.orient,
      last: last ? { from: Chess.sqIndex(last.from), to: Chess.sqIndex(last.to) } : null,
      sel: sv.state === 'playing' ? sv.sel : -1,
      targets: U.getSetting('hints') ? targets : [],
      check: check, coords: U.getSetting('coords'), faceTop: null
    });
    var status = U.$('pzs-status');
    status.className = 'hint center';
    if (sv.state === 'solved') { status.textContent = '✅ Résolu !'; U.addClass(status, 'ok'); }
    else if (sv.state === 'failed') { status.textContent = '❌ Ce n’est pas le bon coup — réessaie.'; status.className = 'error'; }
    else if (sv.state === 'revealed') status.textContent = done() ? 'Solution affichée.' : 'Solution en cours d’affichage…';
    else status.textContent = 'Trait aux ' + (g.turn() === 'w' ? 'Blancs' : 'Noirs') + '.';
    // Une fois résolu ou la solution affichée : toutes les branches du problème
    var treeBox = U.$('pzs-tree'), showTree = (sv.state === 'solved' || sv.state === 'revealed') && PuzzleTree.branched(sv.tree);
    treeBox.style.display = showTree ? '' : 'none';
    if (showTree) {
      renderTree(treeBox, { fen: sv.puzzle.fen, tree: sv.tree, cur: sv.node });
      treeBox.insertBefore(U.el('div', 'hint', 'Toutes les suites :'), treeBox.firstChild);
    }
    U.$('pzs-next').disabled = false;
  }

  function onSolveSquare(idx) {
    if (!sv || sv.state !== 'playing') return;
    var g = sv.game, piece = g.board()[idx], turn = g.turn(), i;
    if (sv.sel >= 0) {
      var targets = g.targets(sv.sel);
      for (i = 0; i < targets.length; i++) {
        if (targets[i].to === idx) {
          var from = sv.sel, promo = targets[i].promo;
          sv.sel = -1;
          if (promo) { askSolvePromotion(turn, from, idx); return; }
          trySolveMove(from, idx, null);
          return;
        }
      }
    }
    if (piece && piece.charAt(0) === turn && idx !== sv.sel) sv.sel = idx; else sv.sel = -1;
    renderSolve();
  }

  function askSolvePromotion(color, from, to) {
    var node = U.el('div', 'promo');
    var size = Math.max(48, Math.min(72, Math.floor(U.viewport().w / 5)));
    ['Q', 'R', 'B', 'N'].forEach(function (t) {
      var b = U.el('button', 'pbtn');
      b.type = 'button';
      b.style.fontSize = Math.round(size * 0.8) + 'px';
      b.style.width = size + 'px'; b.style.height = size + 'px';
      b.appendChild(U.el('div', 'pc pc-' + color + t));
      U.on(b, 'click', function () { U.closeDialog(); trySolveMove(from, to, t.toLowerCase()); });
      node.appendChild(b);
    });
    U.dialog({ title: 'Promotion', node: node, onclose: function () { renderSolve(); } });
  }

  function finishIfDone() {
    if (done()) {
      sv.state = 'solved';
      if (sv.daily) markDailySolved();
      markSolved(sv.puzzle.id);
      Stats.track('puzzle_solved');
      U.fx('end');
      return true;
    }
    return false;
  }

  function playNode(n) {
    var u = PuzzleTree.split(n.m), r = sv.game.move(u.from, u.to, u.promo);
    if (r) sv.node = n;
    return r;
  }

  function trySolveMove(from, to, promo) {
    if (!sv) return;
    // Toute branche du problème est une bonne réponse
    var n = PuzzleTree.find(sv.node, Chess.sqName(from), Chess.sqName(to), promo);
    if (!n) {
      sv.state = 'failed';
      renderSolve();
      U.fx('warn');
      flashTimer = setTimeout(function () { if (sv && sv.state === 'failed') { sv.state = 'playing'; renderSolve(); } }, 900);
      return;
    }
    if (!playNode(n)) { sv.state = 'failed'; renderSolve(); return; }
    U.fx('move');
    if (finishIfDone()) { renderSolve(); return; }
    renderSolve();
    // Réponse de l'adversaire, rejouée automatiquement : une de ses défenses prévues, au hasard
    flashTimer = setTimeout(function () {
      if (!sv) return;
      var replies = sv.node.c;
      if (replies.length && playNode(replies[Math.floor(Math.random() * replies.length)])) U.fx('move');
      finishIfDone();
      renderSolve();
    }, 550);
  }

  function retry() {
    if (!sv) return;
    stopTimers();
    sv.game = Chess.replay(sv.puzzle.fen, []);
    sv.node = sv.tree; sv.sel = -1; sv.state = 'playing';
    renderSolve();
  }

  function hint() {
    if (!sv || sv.state !== 'playing' || done()) return;
    U.toast('Indice : le coup part de la case ' + PuzzleTree.split(sv.node.c[0].m).from);
  }

  // Rejoue la ligne principale à partir de la position actuelle
  function revealSolution() {
    if (!sv) return;
    stopTimers();
    sv.state = 'revealed';
    renderSolve();
    revealTimer = setInterval(function () {
      if (!sv || done()) { clearInterval(revealTimer); revealTimer = null; if (sv) renderSolve(); return; }
      if (playNode(sv.node.c[0])) { U.fx('move'); renderSolve(); } else { clearInterval(revealTimer); revealTimer = null; }
    }, 650);
  }

  function next() {
    if (!sv || !visiblePuzzles || !visiblePuzzles.length) return;
    var cur = -1, i;
    for (i = 0; i < visiblePuzzles.length; i++) if (visiblePuzzles[i].id === sv.puzzle.id) { cur = i; break; }
    openPuzzle(visiblePuzzles[(cur + 1) % visiblePuzzles.length]);
  }

  P.layoutSolve = layoutSolve;
  function layoutSolve() {
    if (!sv || !sv.board) return;
    U.layoutSideBoard(sv.board, 'scr-puzzle-solve', { port: 300, land: 70 });
  }
  window.addEventListener('resize', function () { if (U.hasClass(U.$('scr-puzzle-solve'), 'active')) layoutSolve(); }, false);

  /* ---------- Puzzle Rush solo : 3 minutes, 3 erreurs, score personnel ---------- */
  // ru : {bag, idx, puzzle, tree, node, game, sel, orient, lives, score, endsAt, over, token, msg, board}
  var ru = null, rushBoard = null, rushTickTimer = null, rushTimer = null;

  function stopRushTimers() { clearInterval(rushTickTimer); rushTickTimer = null; clearTimeout(rushTimer); rushTimer = null; }
  function stopRush() { stopRushTimers(); ru = null; }
  function rushEligible() { return (allPuzzles || []).filter(function (p) { return p && p.fen && p.solution && p.solution.length; }); }
  function shuffled(list) {
    var a = list.slice(), i;
    for (i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function drawRushPuzzle() {
    var tries = ru.bag.length + 1, reshuffled = false;
    while (tries-- > 0) {
      if (ru.idx >= ru.bag.length) { if (reshuffled) break; ru.bag = shuffled(ru.bag); ru.idx = 0; reshuffled = true; }
      var p = ru.bag[ru.idx++];
      var g = Chess.replay(p.fen, []);
      if (g) return { p: p, tree: PuzzleTree.fromPuzzle(p), game: g };
    }
    return null;
  }
  function startRush() {
    function begin(list) {
      stopRushTimers();
      ru = { bag: shuffled(list), idx: 0, puzzle: null, tree: null, node: null, game: null, sel: -1, orient: 'w', lives: 3, score: 0, endsAt: Date.now() + 180000, over: false, token: 0, msg: '' };
      App.show('rush');
      nextRushPuzzle();
      rushTickTimer = setInterval(rushTick, 200);
      rushTick();
    }
    if (allPuzzles && allPuzzles.length) begin(rushEligible());
    else loadPuzzles(function (err, list) {
      if (err || !list || !list.length) { U.toast('Impossible de charger les problèmes.'); return; }
      allPuzzles = list;
      begin(rushEligible());
    });
  }
  function nextRushPuzzle() {
    if (!ru || ru.over) return;
    var drawn = drawRushPuzzle();
    if (!drawn) { endRush(); return; }
    ru.puzzle = drawn.p; ru.tree = drawn.tree; ru.node = drawn.tree; ru.game = drawn.game;
    ru.orient = drawn.game.turn(); ru.sel = -1; ru.msg = ''; ru.token++;
    if (!rushBoard) { rushBoard = new Board(U.$('rush-board')); rushBoard.onSquare = onRushSquare; }
    ru.board = rushBoard;
    layoutRush();
    renderRush();
  }
  function rushHearts() { var s = '', i; for (i = 0; i < 3; i++) s += i < ru.lives ? '♥' : '♡'; return s; }
  function renderRush() {
    if (!ru || !ru.game) return;
    var g = ru.game, last = g.lastMove(), check = -1, i;
    if (last && /[+#]$/.test(last.san)) {
      var board = g.board();
      for (i = 0; i < 64; i++) if (board[i] === g.turn() + 'K') check = i;
    }
    rushBoard.render({
      board: g.board(), orient: ru.orient,
      last: last ? { from: Chess.sqIndex(last.from), to: Chess.sqIndex(last.to) } : null,
      sel: ru.sel, targets: U.getSetting('hints') ? g.targets(ru.sel) : [],
      check: check, coords: U.getSetting('coords'), faceTop: null
    });
    U.$('rush-info').textContent = 'Score : ' + ru.score + ' · Vies : ' + rushHearts();
    var status = U.$('rush-status');
    if (ru.msg) { status.textContent = ru.msg; status.className = ru.msg.indexOf('❌') === 0 ? 'error' : 'hint center ok'; }
    else { status.textContent = 'Trait aux ' + (g.turn() === 'w' ? 'Blancs' : 'Noirs') + '.'; status.className = 'hint center'; }
  }
  function onRushSquare(idx) {
    if (!ru || ru.over || !ru.game) return;
    var g = ru.game, piece = g.board()[idx], turn = g.turn(), i;
    if (ru.sel >= 0) {
      var targets = g.targets(ru.sel);
      for (i = 0; i < targets.length; i++) {
        if (targets[i].to === idx) {
          var from = ru.sel, promo = targets[i].promo;
          ru.sel = -1;
          if (promo) { askRushPromotion(turn, from, idx); return; }
          tryRushMove(from, idx, null);
          return;
        }
      }
    }
    if (piece && piece.charAt(0) === turn && idx !== ru.sel) ru.sel = idx; else ru.sel = -1;
    renderRush();
  }
  function askRushPromotion(color, from, to) {
    var node = U.el('div', 'promo');
    var size = Math.max(48, Math.min(72, Math.floor(U.viewport().w / 5)));
    ['Q', 'R', 'B', 'N'].forEach(function (t) {
      var b = U.el('button', 'pbtn');
      b.type = 'button';
      b.style.fontSize = Math.round(size * 0.8) + 'px';
      b.style.width = size + 'px'; b.style.height = size + 'px';
      b.appendChild(U.el('div', 'pc pc-' + color + t));
      U.on(b, 'click', function () { U.closeDialog(); tryRushMove(from, to, t.toLowerCase()); });
      node.appendChild(b);
    });
    U.dialog({ title: 'Promotion', node: node, onclose: function () { renderRush(); } });
  }
  function rushPlayNode(n) {
    var u = PuzzleTree.split(n.m), r = ru.game.move(u.from, u.to, u.promo);
    if (r) ru.node = n;
    return r;
  }
  function rushSolved() {
    ru.score++; ru.msg = '✅ Résolu !';
    U.fx('end');
    renderRush();
    var tk = ru.token;
    rushTimer = setTimeout(function () { if (ru && !ru.over && ru.token === tk) nextRushPuzzle(); }, 650);
  }
  function tryRushMove(from, to, promo) {
    if (!ru || ru.over) return;
    var n = PuzzleTree.find(ru.node, Chess.sqName(from), Chess.sqName(to), promo);
    if (!n) {
      ru.lives--; ru.msg = '❌ Mauvaise réponse.'; ru.sel = -1;
      U.fx('warn');
      renderRush();
      if (ru.lives <= 0) { endRush(); return; }
      var tk = ru.token;
      rushTimer = setTimeout(function () { if (ru && !ru.over && ru.token === tk) nextRushPuzzle(); }, 800);
      return;
    }
    if (!rushPlayNode(n)) { ru.msg = '❌ Mauvaise réponse.'; renderRush(); return; }
    U.fx('move');
    if (!ru.node.c.length) { rushSolved(); return; }
    renderRush();
    var tk2 = ru.token;
    rushTimer = setTimeout(function () {
      if (!ru || ru.over || ru.token !== tk2) return;
      var replies = ru.node.c;
      if (replies.length && rushPlayNode(replies[Math.floor(Math.random() * replies.length)])) U.fx('move');
      if (!ru.node.c.length) rushSolved(); else renderRush();
    }, 550);
  }
  function rushTick() {
    if (!ru) return;
    if (!U.hasClass(U.$('scr-rush'), 'active')) { stopRush(); return; }
    var left = ru.endsAt - Date.now(), tEl = U.$('rush-timer');
    tEl.textContent = U.fmtClock(Math.max(0, left));
    U.toggleClass(tEl, 'low', left < 10000 && left > 0);
    if (left <= 0) endRush();
  }
  function endRush() {
    if (!ru || ru.over) return;
    ru.over = true;
    stopRushTimers();
    var best = U.store.get('rush-best', 0), rec = ru.score > best;
    if (rec) U.store.set('rush-best', ru.score);
    U.fx('end');
    U.dialog({
      title: 'Puzzle Rush terminé',
      text: 'Score : ' + ru.score + ' problème(s) résolu(s). ' + (rec && ru.score > 0 ? 'Nouveau record !' : 'Record personnel : ' + Math.max(best, ru.score) + '.'),
      buttons: [
        { label: 'Rejouer', primary: true, fn: function () { startRush(); } },
        { label: 'Problèmes', fn: function () { App.show('puzzles'); } }
      ]
    });
  }
  function layoutRush() {
    if (!ru || !rushBoard) return;
    U.layoutSideBoard(rushBoard, 'scr-rush', { port: 300, land: 70 });
  }
  window.addEventListener('resize', function () { if (U.hasClass(U.$('scr-rush'), 'active')) layoutRush(); }, false);

  /* ---------- Éditeur : placement des pièces (phase 1) puis coups de la solution (phase 2) ---------- */
  // ed : {phase:1|2, board:[64], turn:'w'|'b', tool (code pièce 'wK'.. ou 'erase' ou null),
  //       fen, tree (arbre de solution, puzzletree.js), path (nœuds de la racine au coup affiché), game (position de ce
  //       coup), sel} — null quand l'éditeur n'est pas ouvert. Jouer un autre coup depuis un coup déjà suivi crée une
  //       branche (une sous-branche si on est déjà dans une branche).
  var ed = null, editorBoard = null, turnSeg = null;
  var PALETTE = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
  var paletteBtns = null;

  function emptyBoard() { var b = [], i; for (i = 0; i < 64; i++) b.push(null); return b; }
  function startBoard() { return Chess.parseFen(Chess.START).board; }

  function buildPalette() {
    var box = U.$('pze-palette');
    U.clear(box);
    paletteBtns = {};
    PALETTE.forEach(function (code) {
      var b = U.el('button', 'pzbtn');
      b.type = 'button';
      b.appendChild(U.el('div', 'pc pc-' + code));
      U.on(b, 'click', function () { if (ed) { ed.tool = code; renderPalette(); } });
      paletteBtns[code] = b;
      box.appendChild(b);
    });
    var er = U.el('button', 'pzbtn erase', '✕');
    er.type = 'button';
    U.on(er, 'click', function () { if (ed) { ed.tool = 'erase'; renderPalette(); } });
    paletteBtns.erase = er;
    box.appendChild(er);
  }

  function renderPalette() {
    if (!paletteBtns) return;
    var k;
    for (k in paletteBtns) if (paletteBtns.hasOwnProperty(k)) U.toggleClass(paletteBtns[k], 'on', !!ed && ed.tool === k);
  }

  // editing : problème existant à modifier (bouton « Modif. ») — l'éditeur s'ouvre alors directement sur ses coups
  // de solution, rejoués depuis sa position (« ‹ Échiquier » pour changer la position elle-même).
  P.openEditor = function (editing) {
    ed = { phase: 1, board: startBoard(), turn: 'w', tool: null, fen: null, game: null, sel: -1, tree: PuzzleTree.fromLine([]), path: [], editing: editing || null };
    if (!editorBoard) { editorBoard = new Board(U.$('pze-board')); editorBoard.onSquare = onEditorSquare; }
    if (!paletteBtns) buildPalette();
    if (editing) loadIntoEditor(editing);
    if (turnSeg) turnSeg.set(ed.turn);
    U.$('pze-err1').textContent = '';
    U.$('pze-heading').textContent = editing ? 'Modifier un problème' : 'Proposer un problème';
    App.show('puzzle-editor');
    layoutEditor();
    renderEditor();
  };

  function loadIntoEditor(p) {
    var pos;
    try { pos = Chess.parseFen(p.fen); new Chess.Game(p.fen); } catch (e) { return; }
    ed.board = pos.board.slice(); ed.turn = pos.turn;
    ed.fen = p.fen; ed.phase = 2;
    ed.tree = PuzzleTree.clone(PuzzleTree.fromPuzzle(p));
    // Affiche la position après la ligne principale
    var path = [], n = ed.tree;
    while (n.c.length) { n = n.c[0]; path.push(n); }
    goTo(path);
  }

  // Place l'éditeur sur un coup de l'arbre (path : nœuds depuis la racine) en rejouant la position
  function goTo(path) {
    var g = new Chess.Game(ed.fen), ok = [], i;
    for (i = 0; i < path.length; i++) {
      var u = PuzzleTree.split(path[i].m);
      if (!g.move(u.from, u.to, u.promo)) break;
      ok.push(path[i]);
    }
    ed.game = g; ed.path = ok; ed.sel = -1;
  }
  function curNode() { return ed.path.length ? ed.path[ed.path.length - 1] : ed.tree; }
  function parentNode() { return ed.path.length > 1 ? ed.path[ed.path.length - 2] : ed.tree; }

  function onEditorSquare(idx) {
    if (!ed) return;
    if (ed.phase === 1) { placePiece(idx); return; }
    var g = ed.game, piece = g.board()[idx], turn = g.turn(), i;
    if (ed.sel >= 0) {
      var targets = g.targets(ed.sel);
      for (i = 0; i < targets.length; i++) {
        if (targets[i].to === idx) {
          var from = ed.sel, promo = targets[i].promo;
          ed.sel = -1;
          if (promo) { askEditorPromotion(turn, from, idx); return; }
          playEditorMove(from, idx, null);
          return;
        }
      }
    }
    if (piece && piece.charAt(0) === turn && idx !== ed.sel) ed.sel = idx; else ed.sel = -1;
    renderEditor();
  }

  function placePiece(idx) {
    if (!ed.tool) return;   // aucun outil choisi dans la palette : rien à faire
    ed.board[idx] = ed.tool === 'erase' ? null : ed.tool;
    renderEditor();
  }

  function askEditorPromotion(color, from, to) {
    var node = U.el('div', 'promo');
    var size = Math.max(48, Math.min(72, Math.floor(U.viewport().w / 5)));
    ['Q', 'R', 'B', 'N'].forEach(function (t) {
      var b = U.el('button', 'pbtn');
      b.type = 'button';
      b.style.fontSize = Math.round(size * 0.8) + 'px';
      b.style.width = size + 'px'; b.style.height = size + 'px';
      b.appendChild(U.el('div', 'pc pc-' + color + t));
      U.on(b, 'click', function () { U.closeDialog(); playEditorMove(from, to, t.toLowerCase()); });
      node.appendChild(b);
    });
    U.dialog({ title: 'Promotion', node: node, onclose: function () { renderEditor(); } });
  }

  // Coup joué : suit la branche existante si c'est le même coup, sinon en crée une nouvelle
  function playEditorMove(from, to, promo) {
    var rec = ed.game.move(from, to, promo);
    if (!rec) return;
    var parent = curNode(), before = parent.c.length;
    var n = PuzzleTree.child(parent, rec.from + rec.to + (rec.promo || ''));
    ed.path.push(n);
    U.fx('move');
    if (before && parent.c.length > before) U.toast('Nouvelle branche');
    renderEditor();
  }

  // Revient au coup précédent (sans rien effacer)
  function editorBack() {
    if (!ed || !ed.path.length) return;
    ed.game.undo();
    ed.path.pop(); ed.sel = -1;
    renderEditor();
  }

  // Supprime le coup affiché et tout ce qui le suit (ses branches comprises)
  function editorDelete() {
    if (!ed || !ed.path.length) return;
    var n = curNode(), parent = parentNode();
    function go() {
      parent.c.splice(parent.c.indexOf(n), 1);
      ed.game.undo(); ed.path.pop(); ed.sel = -1;
      renderEditor();
    }
    if (n.c.length) U.confirm('Supprimer ce coup ?', 'Les coups qui le suivent (et leurs branches) seront aussi supprimés.', 'Supprimer', 'Annuler', go, null, true);
    else go();
  }

  // La branche du coup affiché devient la suite principale (affichée en premier, rejouée par « Voir la solution »)
  function editorPromote() {
    if (!ed || !ed.path.length) return;
    var n = curNode(), parent = parentNode(), i = parent.c.indexOf(n);
    if (i <= 0) return;
    parent.c.splice(i, 1); parent.c.unshift(n);
    renderEditor();
  }

  function toPhase2() {
    if (!ed) return;
    var wKings = 0, bKings = 0, i;
    for (i = 0; i < 64; i++) {
      if (ed.board[i] === 'wK') wKings++;
      else if (ed.board[i] === 'bK') bKings++;
    }
    var err = U.$('pze-err1');
    if (wKings !== 1 || bKings !== 1) { err.textContent = 'Il faut exactement un roi blanc et un roi noir.'; return; }
    var fen = Chess.boardToFen(ed.board, ed.turn), g;
    try { g = new Chess.Game(fen); } catch (e) { err.textContent = 'Position invalide : ' + e.message; return; }
    if (!g.legalMoves().length) { err.textContent = 'Cette position n’a aucun coup légal : il en faut au moins un à jouer.'; return; }
    err.textContent = '';
    ed.fen = fen; ed.game = g; ed.sel = -1; ed.tree = PuzzleTree.fromLine([]); ed.path = []; ed.phase = 2;
    renderEditor();
  }

  function backToPhase1() {
    if (!ed) return;
    function go() { ed.phase = 1; ed.fen = null; ed.game = null; ed.tree = PuzzleTree.fromLine([]); ed.path = []; renderEditor(); }
    if (ed.tree.c.length) U.confirm('Retourner à l’échiquier ?', 'Les coups déjà joués seront perdus.', 'Continuer', 'Annuler', go, null, true);
    else go();
  }

  function renderEditorMoves() {
    var box = U.$('pze-sol-list');
    if (!ed.tree.c.length) { U.clear(box); box.textContent = 'Aucun coup joué pour l’instant.'; return; }
    renderTree(box, { fen: ed.fen, tree: ed.tree, cur: ed.path.length ? curNode() : null, onPick: function (path) { goTo(path); renderEditor(); } });
  }

  function renderEditor() {
    if (!ed) return;
    U.$('pze-phase1').style.display = ed.phase === 1 ? 'block' : 'none';
    U.$('pze-phase2').style.display = ed.phase === 2 ? 'block' : 'none';
    if (ed.phase === 1) {
      editorBoard.render({ board: ed.board, orient: 'w', last: null, sel: -1, targets: [], check: -1, coords: U.getSetting('coords'), faceTop: null });
      renderPalette();
    } else {
      var g = ed.game, last = g.lastMove(), check = -1;
      if (last && /[+#]$/.test(last.san)) {
        var b = g.board();
        for (var s = 0; s < 64; s++) if (b[s] === g.turn() + 'K') check = s;
      }
      var targets = ed.sel >= 0 ? g.targets(ed.sel) : [];
      editorBoard.render({
        board: g.board(), orient: 'w',
        last: last ? { from: Chess.sqIndex(last.from), to: Chess.sqIndex(last.to) } : null,
        sel: ed.sel, targets: U.getSetting('hints') ? targets : [], check: check,
        coords: U.getSetting('coords'), faceTop: null
      });
      U.$('pze-turn-label').textContent = g.turn() === 'w' ? 'Blancs' : 'Noirs';
      renderEditorMoves();
      var n = ed.path.length ? curNode() : null;
      U.$('pze-undo').disabled = !n;
      U.$('pze-delnode').disabled = !n;
      U.$('pze-promote').disabled = !n || parentNode().c.indexOf(n) <= 0;
      U.$('pze-done2').disabled = !ed.tree.c.length;
    }
  }

  function layoutEditor() {
    if (!editorBoard) return;
    U.layoutSideBoard(editorBoard, 'scr-puzzle-editor', { port: 330, land: 70 });
  }
  window.addEventListener('resize', function () { if (U.hasClass(U.$('scr-puzzle-editor'), 'active')) layoutEditor(); }, false);

  function finishEditorToSubmit() {
    if (!ed || !ed.tree.c.length) return;
    proposeDialog({ fen: ed.fen, tree: ed.tree }, ed.editing);
  }

  /* ---------- Demander la suppression d'un problème ---------- */
  // Envoie la demande au relais ; elle n'est traitée que si Turos14 la valide dans l'admin.
  function requestDeletion(p) {
    var node = U.el('div');
    var reasonIn = U.el('input', 'txt'); reasonIn.placeholder = 'Raison (optionnel) : doublon, erreur…'; reasonIn.setAttribute('autocomplete', 'off');
    node.appendChild(reasonIn);
    U.dialog({
      title: 'Demander la suppression',
      text: '« ' + (p.title || ('Problème #' + p.id)) + ' » ne sera supprimé qu’après validation par Turos14 dans l’administration.',
      node: node,
      buttons: [{ label: 'Annuler' }, { label: 'Envoyer', primary: true, fn: function () {
        sendToRelay({ kind: 'delete', ids: p.id, title: p.title || '', reason: reasonIn.value },
          'Demande de suppression envoyée. Elle sera appliquée après validation par Turos14.');
      } }]
    });
  }

  // Envoie la demande au relais ; en cas d'échec, affiche l'erreur (pas d'autre canal : réessayer plus tard).
  function sendToRelay(payload, okText) {
    U.toast('Envoi…');
    U.ajax('POST', RELAY_URL, payload, function (err, res) {
      if (err && (err.network || err.status >= 500)) {   // injoignable, ou clé GitHub refusée (502)
        var why = err.status >= 500 ? err.message : 'pas de réponse' + (err.status ? ' (HTTP ' + err.status + ')' : '') + ' — adresse de l’appli : ' + location.origin;
        U.dialog({ title: 'Envoi impossible', text: 'L’envoi n’a pas abouti (' + why + '). Ta demande n’a pas été transmise : réessaie un peu plus tard.',
          buttons: [{ label: 'OK', primary: true }] });
        return;
      }
      if (err) { U.dialog({ title: 'Envoi refusé', text: err.message, buttons: [{ label: 'OK', primary: true }] }); return; }
      U.dialog({ title: 'Merci !', text: okText + (res.number ? ' (suivi : demande n° ' + res.number + ')' : ''), buttons: [{ label: 'OK', primary: true }] });
    }, 20000);
  }

  /* ---------- Proposer un problème ---------- */
  // d : {fen, solutionRaw, title, author, category, difficulty, description}. editing : problème modifié (demande
  // « edit »), sinon nouvelle proposition (« propose »). Dans les deux cas, modération par Turos14 avant publication.
  function sendPuzzleRequest(d, editing) {
    var uci = PuzzleTree.toText(PuzzleTree.parse(d.solutionRaw).tree);   // texte normalisé (déjà validé)
    var payload = { kind: editing ? 'edit' : 'propose', fen: d.fen, solution: uci, title: d.title, category: d.category,
      difficulty: d.difficulty || '', description: d.description };
    if (editing) payload.id = editing.id; else payload.author = d.author;
    sendToRelay(payload, editing
      ? 'Modification envoyée. Elle sera appliquée après validation par Turos14.'
      : 'Problème envoyé. Il apparaîtra dans la liste après validation par Turos14.');
  }

  // prefill : {fen, tree} si on vient de l'éditeur visuel (champs FEN/solution masqués, déjà
  // valides par construction — revérifiés quand même avant l'envoi) ; sinon saisie texte libre.
  // editing : problème existant (bouton « Modif. ») dont les champs pré-remplissent le formulaire.
  function proposeDialog(prefill, editing) {
    var node = U.el('div');
    var fenIn = null, solIn = null;
    if (prefill) {
      var n = PuzzleTree.size(prefill.tree), br = PuzzleTree.branched(prefill.tree);
      node.appendChild(U.el('p', 'hint', 'Position et solution construites avec l’éditeur (' + n + ' coup' + (n > 1 ? 's' : '') + (br ? ', avec branches' : '') + ').'));
    } else {
      fenIn = U.el('input', 'txt'); fenIn.placeholder = 'FEN de départ'; fenIn.value = editing ? editing.fen : Chess.START; fenIn.setAttribute('autocomplete', 'off');
      node.appendChild(fenIn);
      solIn = U.el('input', 'txt'); solIn.placeholder = 'Solution, coups UCI séparés par des espaces (ex: d1h5 g7g6 h5f7)'; solIn.setAttribute('autocomplete', 'off');
      if (editing) solIn.value = PuzzleTree.toText(PuzzleTree.fromPuzzle(editing));
      node.appendChild(solIn);
    }
    var row = U.el('div', 'fieldrow');
    var titleIn = U.el('input', 'txt'); titleIn.placeholder = 'Titre (optionnel)'; titleIn.setAttribute('autocomplete', 'off');
    var authorIn = U.el('input', 'txt'); authorIn.placeholder = 'Ton pseudo (optionnel)'; authorIn.setAttribute('autocomplete', 'off');
    authorIn.value = U.store.get('puzzleAuthor', '');
    row.appendChild(titleIn);
    if (!editing) row.appendChild(authorIn);   // une modification garde l'auteur d'origine
    node.appendChild(row);
    // Catégories : touche celles qui existent déjà (plusieurs possibles) ; le champ texte garde la liste choisie et
    // sert aussi à en écrire de nouvelles (séparées par des virgules).
    var catChips = U.el('div', 'chips pz-cat-chips');
    var categoryIn = U.el('input', 'txt');
    categoryIn.placeholder = 'Nouvelles catégories (optionnel, séparées par des virgules)';
    categoryIn.setAttribute('autocomplete', 'off');
    categoryIn.value = U.store.get('puzzleCategory', '');
    node.appendChild(U.el('p', 'hint', 'Catégories (optionnel) : touche une ou plusieurs catégories existantes, ou écris-en de nouvelles.'));
    node.appendChild(catChips);
    node.appendChild(categoryIn);
    function typedCats() {
      return categoryIn.value.split(',').map(function (c) { return c.replace(/^\s+|\s+$/g, ''); }).filter(function (c) { return c; });
    }
    function paintCatChips() {
      U.clear(catChips);
      var existing = computeCategories(allPuzzles || []);
      catChips.style.display = existing.length ? '' : 'none';
      var chosen = typedCats().map(function (c) { return c.toLowerCase(); });
      existing.forEach(function (c) {
        catChips.appendChild(U.button(c, 'chip' + (chosen.indexOf(c.toLowerCase()) >= 0 ? ' on' : ''), function () {
          var list = typedCats(), key = c.toLowerCase(), kept = list.filter(function (x) { return x.toLowerCase() !== key; });
          if (kept.length === list.length) kept.push(c);
          categoryIn.value = kept.join(', ');
          paintCatChips();
        }));
      });
    }
    U.on(categoryIn, 'input', paintCatChips);
    U.on(categoryIn, 'keyup', paintCatChips);   // anciens navigateurs sans évènement « input » fiable
    var descIn = U.el('textarea', 'txt pz-desc-in');
    descIn.placeholder = 'Description (optionnel) : contexte, thème, consigne…';
    descIn.setAttribute('maxlength', String(DESCRIPTION_MAX));
    descIn.rows = 3;
    node.appendChild(descIn);
    if (editing) {
      titleIn.value = editing.title || '';
      categoryIn.value = categoriesOf(editing).join(', ');
      descIn.value = editing.description || '';
    }
    paintCatChips();
    // Liste pas encore chargée (éditeur ouvert sans passer par la liste) : on la charge pour proposer les catégories
    if (!allPuzzles) loadPuzzles(function (err, list) { if (!err && list && !allPuzzles) { allPuzzles = list; paintCatChips(); } });
    node.appendChild(U.el('p', 'hint', 'Niveau de difficulté (optionnel) :'));
    var diffBox = U.el('div');
    node.appendChild(diffBox);
    var diffOptions = [{ v: '', label: 'Non précisé' }];
    DIFFICULTIES.forEach(function (d) { diffOptions.push({ v: d, label: DIFF_LABEL[d] }); });
    var diffSeg = U.segmented(diffBox, diffOptions, editing && editing.difficulty ? editing.difficulty : '', null);
    if (!prefill) node.appendChild(U.el('p', 'hint', 'Le coup à trouver, puis en alternance les réponses forcées de l’adversaire. Format UCI : « e2e4 », ou « e7e8q » pour une promotion. Branches entre parenthèses, après le coup qu’elles remplacent : « d1h5 g7g6 (g8f6 h5f7) h5f7 ».'));
    var err = U.el('div', 'error');
    node.appendChild(err);
    var buttons = [{ label: 'Annuler' }];
    if (!prefill) buttons.push({ label: 'Éditeur visuel', fn: function (h) { h.close(true); P.openEditor(editing); } });
    function submit(h) {
      var fen = prefill ? prefill.fen : fenIn.value;
      var solRaw = prefill ? PuzzleTree.toText(prefill.tree) : solIn.value;
      var msg = validatePuzzle(fen, solRaw);
      var description = descIn.value.replace(/^\s+|\s+$/g, '');
      if (!msg && description.length > DESCRIPTION_MAX) msg = 'Description trop longue (' + DESCRIPTION_MAX + ' caractères maximum).';
      if (msg) { err.textContent = msg; return; }
      err.textContent = '';
      if (!editing) {
        U.store.set('puzzleAuthor', authorIn.value);
        U.store.set('puzzleCategory', categoryIn.value);
      }
      h.close(true);
      sendPuzzleRequest({ fen: fen, solutionRaw: solRaw, title: titleIn.value, author: authorIn.value, category: categoryIn.value, difficulty: diffSeg.get(), description: description }, editing);
    }
    buttons.push({ label: 'Envoyer', primary: true, keep: true, fn: submit });
    U.dialog({
      title: editing ? 'Modifier le problème' : 'Proposer un problème',
      text: editing
        ? 'La modification sera appliquée après validation par Turos14 dans l’administration.'
        : 'Le problème est vérifié automatiquement, puis publié après validation par Turos14 dans l’administration.',
      node: node,
      buttons: buttons,
      vertical: buttons.length > 3
    });
  }

  // Pour la course de problèmes (race.js) : même liste, mêmes catégories et niveaux
  P.load = loadPuzzles;
  P.computeCategories = computeCategories;
  P.DIFFICULTIES = DIFFICULTIES;
  P.DIFF_LABEL = DIFF_LABEL;

  P.initScreen = function () {
    U.on(U.$('pz-propose'), 'click', function () { P.openEditor(); });
    U.on(U.$('pz-rush'), 'click', function () { startRush(); });
    U.on(U.$('rush-back'), 'click', function () { stopRush(); App.show('puzzles'); });
    U.on(U.$('rush-quit'), 'click', function () { stopRush(); App.show('puzzles'); });
    U.on(U.$('pzs-back'), 'click', function () { stopTimers(); App.show('puzzles'); });
    U.on(U.$('pzs-hint'), 'click', hint);
    U.on(U.$('pzs-sol'), 'click', revealSolution);
    U.on(U.$('pzs-retry'), 'click', retry);
    U.on(U.$('pzs-next'), 'click', next);

    U.on(U.$('pze-back'), 'click', function () { App.show('puzzles'); });
    U.on(U.$('pze-reset-start'), 'click', function () { if (!ed) return; ed.board = startBoard(); ed.turn = 'w'; if (turnSeg) turnSeg.set('w'); U.$('pze-err1').textContent = ''; renderEditor(); });
    U.on(U.$('pze-clear'), 'click', function () { if (!ed) return; ed.board = emptyBoard(); U.$('pze-err1').textContent = ''; renderEditor(); });
    U.on(U.$('pze-next'), 'click', toPhase2);
    U.on(U.$('pze-text-mode'), 'click', function () { proposeDialog(null, ed && ed.editing); });
    U.on(U.$('pze-back1'), 'click', backToPhase1);
    U.on(U.$('pze-undo'), 'click', editorBack);
    U.on(U.$('pze-delnode'), 'click', editorDelete);
    U.on(U.$('pze-promote'), 'click', editorPromote);
    U.on(U.$('pze-done2'), 'click', finishEditorToSubmit);
    turnSeg = U.segmented(U.$('pze-turn'), [{ v: 'w', label: 'Trait aux Blancs' }, { v: 'b', label: 'Trait aux Noirs' }], 'w', function (v) { if (ed) ed.turn = v; });
  };

  window.Puzzles = P;
})();
