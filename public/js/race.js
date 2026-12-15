/* Course de problèmes privée : créer / rejoindre une course avec un code, résoudre le plus de problèmes possible dans
 * le temps imparti, classement en direct. Réseau : net.js (même mécanisme que les parties en ligne, bascule d'hôte
 * comprise) avec son propre préfixe de salle ; l'hôte fait tourner RaceRoom (raceroom.js, arbitre pur et testé).
 * Problèmes : la liste publique de l'écran « Problèmes » (Puzzles.load), filtrée par catégories et difficultés
 * (plusieurs choix possibles pour chacune ; aucun choix = tout). Chaque appareil résout localement et n'envoie que
 * « problème n° i réussi / raté » à l'hôte. */
(function () {
  'use strict';
  var PREFIX = 'echecs-course-v1-';
  var R = {};
  var puzzles = null, byId = {};                       // liste chargée (setup) et index par id
  var form = { cats: [], diffs: [], duration: 180 };   // réglages de l'écran de création
  var active = null;                                   // course en cours (voir start)

  function $(id) { return U.$(id); }
  function setError(msg) { $('rc-error').textContent = msg || ''; }
  function myName() { return $('rc-name').value.replace(/^\s+|\s+$/g, ''); }
  function myCid() {
    var c = U.store.get('cid', null);
    if (!c) { c = Net.newId(); U.store.set('cid', c); }
    return c;
  }
  function busy(on) { ['rc-create', 'rc-join', 'rc-watch'].forEach(function (id) { $(id).disabled = on; }); }
  function fmtSecs(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  function durLabel(sec) { return sec >= 60 ? (sec / 60) + ' min' : sec + ' s'; }

  /* ---------- Chargement des problèmes ---------- */
  function setPuzzles(list) {
    puzzles = list || [];
    byId = {};
    puzzles.forEach(function (p) { if (p && p.id) byId[String(p.id)] = p; });
  }
  function ensurePuzzles(cb) {
    if (puzzles) { cb(null); return; }
    Puzzles.load(function (err, list) {
      if (err) { cb(err); return; }
      setPuzzles(list);
      cb(null);
    });
  }

  /* ---------- Filtres (écran de création et réglages du créateur) ---------- */
  // Remplit catBox / diffBox / durBox ; settings (modifié sur place) : {cats, diffs, duration} ; onChange() à chaque choix.
  function buildFilters(catBox, diffBox, durBox, settings, onChange) {
    var cats = Puzzles.computeCategories(puzzles || []);
    function toggle(list, v) { var i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); }
    // Une catégorie choisie qui n'existe plus (problèmes supprimés) est oubliée
    settings.cats = settings.cats.filter(function (c) { return cats.map(function (x) { return x.toLowerCase(); }).indexOf(c) >= 0; });
    function chips(box, items, list) {
      U.clear(box);
      U.addClass(box, 'chips');
      box.appendChild(U.button(items.allLabel, 'chip' + (list.length ? '' : ' on'), function () {
        list.length = 0; paint(); onChange();
      }));
      items.list.forEach(function (it) {
        box.appendChild(U.button(it.label, 'chip' + (list.indexOf(it.v) >= 0 ? ' on' : ''), function () {
          toggle(list, it.v); paint(); onChange();
        }));
      });
    }
    function paint() {
      chips(catBox, { allLabel: 'Toutes', list: cats.map(function (c) { return { v: c.toLowerCase(), label: c }; }) }, settings.cats);
      chips(diffBox, { allLabel: 'Toutes', list: Puzzles.DIFFICULTIES.map(function (d) { return { v: d, label: Puzzles.DIFF_LABEL[d] }; }) }, settings.diffs);
    }
    paint();
    U.segmented(durBox, RaceRoom.DURATIONS.map(function (d) { return { v: d, label: durLabel(d) }; }), settings.duration, function (v) {
      settings.duration = v; onChange();
    });
  }

  function countText(n) {
    return n ? n + ' problème' + (n > 1 ? 's' : '') + ' correspond' + (n > 1 ? 'ent' : '') + ' à ces choix.'
      : 'Aucun problème ne correspond à ces choix.';
  }

  /* ---------- Écran de création ---------- */
  R.renderSetup = function () {
    $('rc-name').value = U.store.get('online-name', '');
    $('rc-status').textContent = Net.supported() ? '' : 'Ce navigateur ne gère pas WebRTC : la course en ligne est indisponible.';
    refreshResume();
    setError('');
    var saved = U.store.get('race-settings', null);
    if (saved) form = RaceRoom.cleanSettings(saved);
    $('rc-count').textContent = 'Chargement des problèmes…';
    puzzles = null;      // relit la liste à chaque ouverture (elle change sans déploiement)
    ensurePuzzles(function (err) {
      if (!U.hasClass($('scr-race-setup'), 'active')) return;
      if (err) { $('rc-count').textContent = 'Impossible de charger les problèmes (' + err.message + ').'; return; }
      function upd() {
        U.store.set('race-settings', form);
        $('rc-count').textContent = countText(RaceRoom.pool(puzzles, form).length);
      }
      buildFilters($('rc-cats'), $('rc-diffs'), $('rc-dur'), form, upd);
      upd();
    });
  };

  function refreshResume() {
    var box = $('rc-resume'), s = U.store.get('race-session', null);
    U.clear(box);
    if (!s) return;
    var wrap = U.el('div', 'resume');
    wrap.appendChild(U.el('div', null, 'Course en cours : ' + s.code + (s.role === 'spectator' ? ' (spectateur)' : '')));
    var row = U.el('div', 'btnrow');
    row.appendChild(U.button('Oublier', 'btn', function () { U.store.remove('race-session'); refreshResume(); }));
    row.appendChild(U.button('Reprendre', 'btn primary', function () { begin(s, 'resume'); }));
    wrap.appendChild(row);
    box.appendChild(wrap);
  }

  function begin(sess, mode) {
    if (!Net.supported()) { setError('Ce navigateur ne gère pas WebRTC.'); return; }
    setError(''); busy(true);
    ensurePuzzles(function (err) {
      if (err) { busy(false); setError('Impossible de charger les problèmes (' + err.message + ').'); return; }
      Net.loadLib(function (e2) {
        if (e2) { busy(false); setError(e2.message); return; }
        start(sess, mode);
      });
    });
  }

  function create() {
    U.store.set('online-name', myName());
    if (!puzzles) { setError('Problèmes pas encore chargés.'); return; }
    var pool = RaceRoom.pool(puzzles, form);
    if (!pool.length) { setError('Aucun problème ne correspond à ces choix.'); return; }
    begin({ code: Net.newCode(), name: myName() || 'Joueur', role: 'player', settings: RaceRoom.cleanSettings(form), pool: pool }, 'create');
  }

  function join(role) {
    U.store.set('online-name', myName());
    var code = $('rc-code').value;
    if (code.length < 4) { setError('Entre le code de la course.'); return; }
    begin({ code: code, name: myName() || (role === 'player' ? 'Joueur' : 'Spectateur'), role: role }, 'join');
  }

  function showCode(code) {
    var node = U.el('div');
    node.appendChild(U.el('div', 'bigcode', code));
    node.appendChild(U.el('p', 'hint center', 'Donne ce code aux autres joueurs : ils le saisissent dans « Problèmes » → « Course de problèmes » → « Rejoindre ». Tu lances la course quand tout le monde est là.'));
    var buttons = [
      { label: 'Copier', keep: true, fn: function () { U.copy(code, function (ok) { U.toast(ok ? 'Code copié' : 'Copie impossible'); }); } },
      { label: 'Fermer', primary: true }
    ];
    if (navigator.share) buttons.splice(1, 0, { label: 'Partager', keep: true, fn: function () {
      try { navigator.share({ title: 'Course de problèmes', text: 'Rejoins ma course de problèmes d’échecs avec le code ' + code }); } catch (e) { /* ignore */ }
    } });
    U.dialog({ title: 'Code de la course', node: node, buttons: buttons });
  }

  /* ---------- Course ---------- */
  var boardInst = null;

  function start(sess, mode) {
    if (active) active.stop();
    var cid = myCid(), session = null, st = null;
    var opened = false, alive = true, connErr = null, curEpoch = -1, lastV = -1;
    var localStart = 0, localEnd = 0, tickSent = {}, timer = null, lastShown = '', lastSent = 0;
    var cur = null;          // problème en cours : {round, i, id, puzzle, game, node (nœud de l'arbre de solution atteint), sel, state, orient}
    var pending = null;      // minuteur de la réponse automatique / du passage au suivant
    var stat = Stats.netSession('race');

    function send(msg) {
      if (session && session.send(msg)) return true;
      U.toast('Connexion perdue');
      return false;
    }
    function me() { return st && st.you != null ? st.players[st.you] : null; }
    function nowMs() { return new Date().getTime(); }

    // Phase vue par cet appareil (minuteurs locaux recalés à chaque état reçu)
    function phase() {
      if (!st) return 'lobby';
      if (st.phase !== 'countdown' && st.phase !== 'run') return st.phase;
      var t = nowMs();
      if (t < localStart) return 'countdown';
      if (t < localEnd) return 'run';
      return 'over';
    }
    function canLead() {
      if (!st || st.you == null) return false;
      if (st.owner == null || st.owner === st.you) return true;
      return !st.players[st.owner].connected;
    }

    /* --- Problème en cours --- */
    function loadPuzzle(i) {
      clearTimeout(pending); pending = null;
      var p = i < st.order.length ? byId[st.order[i]] : null;
      cur = { round: st.round, i: i, id: st.order[i], puzzle: p, game: null, node: p ? PuzzleTree.fromPuzzle(p) : null, sel: -1, state: 'playing', orient: 'w' };
      if (i >= st.order.length) { cur.state = 'done'; render(); return; }
      if (p) { try { cur.game = Chess.replay(p.fen, []); } catch (e) { cur.game = null; } }
      if (!cur.game) { answer(false); return; }    // problème absent de la liste de cet appareil : compté raté
      cur.orient = cur.game.turn();
      render();
    }

    function answer(ok) {
      if (!cur || cur.state === 'ok' || cur.state === 'bad' || cur.state === 'done') return;
      var i = cur.i, round = cur.round;
      cur.state = ok ? 'ok' : 'bad';
      lastSent = nowMs();
      send({ t: 'answer', r: round, i: i, ok: ok });
      render();
      clearTimeout(pending);
      pending = setTimeout(function () {
        pending = null;
        if (!alive || !st || st.round !== round || phase() !== 'run') return;
        loadPuzzle(i + 1);
      }, ok ? 350 : 700);
    }

    // Garde le problème affiché d'accord avec l'hôte : manche changée, reprise sur un autre problème, ou réponse
    // perdue pendant une coupure (l'hôte n'a pas avancé : on refait le problème qu'il attend).
    function resync() {
      var m = me();
      if (!m || phase() !== 'run') return;
      if (!cur || cur.round !== st.round) { loadPuzzle(m.idx); return; }
      var exp = cur.state === 'ok' || cur.state === 'bad' ? cur.i + 1 : cur.i;
      if (m.idx > exp || (m.idx < exp && nowMs() - lastSent > 2500)) loadPuzzle(m.idx);
    }

    function tryMove(from, to, promo) {
      if (!cur || cur.state !== 'playing' || phase() !== 'run') return;
      var g = cur.game, n = cur.node;
      var rec = g.move(from, to, promo);
      if (!rec) return;
      // Toute branche prévue est une bonne réponse ; en fin de ligne, tout mat est aussi accepté
      var next = PuzzleTree.find(n, rec.from, rec.to, rec.promo);
      var lastMove = n.c.every(function (k) { return !k.c.length; });
      if (!next && !(lastMove && /#$/.test(rec.san))) {
        g.undo();
        U.fx('warn');
        answer(false);
        return;
      }
      U.fx('move');
      cur.node = next || { m: null, c: [] };
      if (!cur.node.c.length) { answer(true); return; }
      cur.state = 'reply';
      render();
      var c = cur;
      pending = setTimeout(function () {
        pending = null;
        if (cur !== c || !alive) return;
        // Réponse de l'adversaire : une de ses défenses prévues, au hasard
        var r = c.node.c[Math.floor(Math.random() * c.node.c.length)], u = PuzzleTree.split(r.m);
        if (c.game.move(u.from, u.to, u.promo)) { c.node = r; U.fx('move'); } else c.node = { m: null, c: [] };
        if (!c.node.c.length) { answer(true); return; }
        c.state = 'playing';
        render();
      }, 300);
    }

    function onSquare(idx) {
      if (!cur || cur.state !== 'playing' || phase() !== 'run') return;
      var g = cur.game, piece = g.board()[idx], turn = g.turn(), i;
      if (cur.sel >= 0) {
        var targets = g.targets(cur.sel);
        for (i = 0; i < targets.length; i++) {
          if (targets[i].to === idx) {
            var from = cur.sel;
            cur.sel = -1;
            if (targets[i].promo) { askPromotion(turn, from, idx); return; }
            tryMove(from, idx, null);
            return;
          }
        }
      }
      cur.sel = piece && piece.charAt(0) === turn && idx !== cur.sel ? idx : -1;
      render();
    }

    function askPromotion(color, from, to) {
      var node = U.el('div', 'promo');
      var size = Math.max(48, Math.min(72, Math.floor(U.viewport().w / 5)));
      ['Q', 'R', 'B', 'N'].forEach(function (t) {
        var b = U.el('button', 'pbtn');
        b.type = 'button';
        b.style.fontSize = Math.round(size * 0.8) + 'px';
        b.style.width = size + 'px'; b.style.height = size + 'px';
        b.appendChild(U.el('div', 'pc pc-' + color + t));
        U.on(b, 'click', function () { U.closeDialog(); tryMove(from, to, t.toLowerCase()); });
        node.appendChild(b);
      });
      U.dialog({ title: 'Promotion', node: node, onclose: function () { render(); } });
    }

    /* --- Affichage --- */
    function renderBoard() {
      var ph = phase();
      if (ph === 'run' && cur && cur.game) {
        var g = cur.game, last = g.lastMove(), check = -1, s;
        if (last && /[+#]$/.test(last.san)) {
          var b = g.board();
          for (s = 0; s < 64; s++) if (b[s] === g.turn() + 'K') check = s;
        }
        var targets = cur.state === 'playing' && cur.sel >= 0 ? g.targets(cur.sel) : [];
        boardInst.render({
          board: g.board(), orient: cur.orient,
          last: last ? { from: Chess.sqIndex(last.from), to: Chess.sqIndex(last.to) } : null,
          sel: cur.state === 'playing' ? cur.sel : -1, targets: U.getSetting('hints') ? targets : [],
          check: check, coords: U.getSetting('coords'), faceTop: null
        });
      } else {
        boardInst.render({ board: Chess.parseFen(Chess.START).board, orient: 'w', last: null, sel: -1, targets: [], check: -1,
          coords: U.getSetting('coords'), faceTop: null });
      }
      var ov = $('rcg-overlay'), ph2 = phase(), txt = '';
      if (ph2 === 'countdown') txt = String(Math.max(1, Math.ceil((localStart - nowMs()) / 1000)));
      else if (ph2 === 'lobby') txt = 'Prêts ?';
      else if (ph2 === 'over') txt = 'Terminé';
      else if (ph2 === 'run' && cur && cur.state === 'ok') txt = '✓';
      else if (ph2 === 'run' && cur && cur.state === 'bad') txt = '✗';
      else if (ph2 === 'run' && (!me() || (cur && cur.state === 'done'))) txt = me() ? 'Plus de problèmes !' : '';
      ov.textContent = txt;
      ov.className = 'race-ov' + (txt ? ' show' : '') + (cur && cur.state === 'bad' && ph2 === 'run' ? ' bad' : '') +
        (cur && cur.state === 'ok' && ph2 === 'run' ? ' ok' : '');
    }

    function renderTimer() {
      var ph = phase(), t = nowMs(), txt;
      if (ph === 'countdown') txt = 'Départ dans ' + Math.max(1, Math.ceil((localStart - t) / 1000)) + ' s';
      else if (ph === 'run') txt = fmtSecs(localEnd - t);
      else if (ph === 'over') txt = 'Course terminée';
      else txt = 'Salon · ' + durLabel(st ? st.duration : 180);
      $('rcg-timer').textContent = txt;
      U.toggleClass($('rcg-timer'), 'low', ph === 'run' && localEnd - t < 10000);
    }

    function filtersText() {
      var c = st.cats.length ? st.cats.join(', ') : 'toutes catégories';
      var d = st.diffs.length ? st.diffs.map(function (x) { return Puzzles.DIFF_LABEL[x] || x; }).join(', ') : 'toutes difficultés';
      return c + ' · ' + d + ' · ' + durLabel(st.duration) + ' · ' + st.order.length + ' problème' + (st.order.length > 1 ? 's' : '');
    }

    function renderSide() {
      var ph = phase(), m = me();
      var head = 'Course ' + session.code;
      if (connErr) head += ' · reconnexion…';
      else if (session.isHost()) head += ' · hôte';
      $('rcg-title').textContent = head;
      $('rcg-info').textContent = filtersText();
      var status = $('rcg-status'), s = '';
      status.className = 'hint center';
      if (!m) s = 'Tu regardes cette course en spectateur.';
      else if (ph === 'lobby' || ph === 'over') {
        if (canLead()) s = ph === 'lobby' ? 'Lance la course quand tout le monde est là (' + st.players.length + ' joueur' + (st.players.length > 1 ? 's' : '') + ').' : '';
        else s = 'En attente du lancement par ' + st.players[st.owner].name + '.';
      } else if (ph === 'countdown') s = 'Prépare-toi…';
      else if (cur && cur.state === 'done') s = 'Tu as fait tous les problèmes de la course !';
      else if (cur && cur.game) {
        s = 'Problème ' + (cur.i + 1) + ' · trait aux ' + (cur.orient === 'w' ? 'Blancs' : 'Noirs') + ' : trouve le meilleur coup.';
      }
      status.textContent = s;
      var lead = !!m && canLead() && (ph === 'lobby' || ph === 'over');
      $('rcg-start').style.display = lead ? '' : 'none';
      $('rcg-start').textContent = ph === 'over' ? 'Nouvelle manche' : 'Lancer la course';
      $('rcg-settings').style.display = lead ? '' : 'none';
      $('rcg-skip').style.display = m && ph === 'run' && cur && cur.game && cur.state !== 'done' ? '' : 'none';
      $('rcg-skip').disabled = !(cur && cur.state === 'playing');
      renderPlayers();
    }

    function renderPlayers() {
      var box = $('rcg-players'), ph = phase();
      U.clear(box);
      box.appendChild(U.el('h3', null, ph === 'over' ? 'Résultats' : 'Joueurs'));
      var medals = ['🥇', '🥈', '🥉'], total = st.order.length;
      st.ranking.forEach(function (pi, rank) {
        var p = st.players[pi];
        var row = U.el('div', 'race-row' + (pi === st.you ? ' me' : '') + (p.connected ? '' : ' off'));
        var lbl = (ph === 'over' && p.score && rank < 3 ? medals[rank] + ' ' : (rank + 1) + '. ') + p.name +
          (pi === st.owner ? ' ★' : '') + (p.connected ? '' : ' (déconnecté)');
        row.appendChild(U.el('span', 'race-name', lbl));
        var sc = U.el('span', 'race-score', String(p.score));
        row.appendChild(sc);
        var bar = U.el('div', 'race-bar'), fill = U.el('i');
        fill.style.width = (total ? Math.min(100, Math.round(p.idx / total * 100)) : 0) + '%';
        bar.appendChild(fill);
        row.appendChild(bar);
        if (p.errors) row.appendChild(U.el('span', 'race-err', p.errors + ' raté' + (p.errors > 1 ? 's' : '')));
        box.appendChild(row);
      });
      if (st.spectators) box.appendChild(U.el('p', 'hint', st.spectators + ' spectateur' + (st.spectators > 1 ? 's' : '')));
    }

    function render() {
      if (!opened || !st) return;
      renderBoard();
      renderTimer();
      renderSide();
    }

    // Toutes les 200 ms : minuteur, compte à rebours, fin de course (prévient l'hôte une fois par manche)
    function onTimer() {
      if (!alive || !st) return;
      var ph = phase();
      var key = ph + '|' + (ph === 'run' || ph === 'countdown' ? Math.ceil(((ph === 'run' ? localEnd : localStart) - nowMs()) / 1000) : '');
      resync();
      if (ph === 'over' && st.phase !== 'over' && !tickSent[st.round]) { tickSent[st.round] = true; send({ t: 'tick' }); }
      if (key !== lastShown) {
        if (lastShown.indexOf('countdown|') === 0 && ph === 'run') U.fx('end');
        else if (ph === 'countdown') U.fx('tap');
        if (ph === 'over' && lastShown.indexOf('run|') === 0) { clearTimeout(pending); pending = null; U.fx('end'); }
        lastShown = key;
        render();
      }
    }

    /* --- Réseau --- */
    function apply(s) {
      if (!alive) return;
      if (s.epoch < curEpoch || (s.epoch === curEpoch && s.v < lastV)) return;
      curEpoch = s.epoch; lastV = s.v;
      s._at = nowMs();                       // pour recaler les minuteurs si cet appareil devient l'hôte
      connErr = null;
      var prevRound = st ? st.round : -1;
      st = s;
      if (s.phase === 'countdown' || s.phase === 'run') { localStart = s._at + s.startIn; localEnd = s._at + s.left; }
      if (s.round !== prevRound) { clearTimeout(pending); pending = null; cur = null; }
      var m = me();
      resync();
      U.store.set('race-session', { code: session.code, cid: cid, name: sess.name, role: m ? 'player' : 'spectator', lastState: s });
      // Direct (admin) : seul l'hôte envoie, sans aucun nom, et seulement si tous les joueurs ont accepté
      Live.race(s.live && m && session.isHost() ? s.gid : null, s);
      if (!opened) {
        opened = true;
        busy(false);
        App.setLive(true);
        App.show('race');
        layout();
        timer = setInterval(onTimer, 200);
        if (mode === 'create') showCode(session.code);
      }
      render();
    }

    function failed(reason) {
      if (!opened) { stop(); busy(false); setError(reason); return; }
      U.dialog({
        title: 'Connexion perdue', text: reason,
        buttons: [
          { label: 'Quitter', fn: function () { quit(true); } },
          { label: 'Réessayer', primary: true, fn: function () { connErr = 'retry'; session.retries = 0; session.lost = false; session.open('resume'); } }
        ]
      });
    }

    function stop() {
      alive = false;
      clearInterval(timer); timer = null;
      clearTimeout(pending); pending = null;
      if (session) session.leave();
      active = null;
    }

    function quit(force) {
      var ph = phase();
      function go() {
        var forget = !me() || ph === 'over' || ph === 'lobby';
        stop();
        if (forget) U.store.remove('race-session');
        App.setLive(false);
        App.show('race-setup');
      }
      if (!force && me() && (ph === 'run' || ph === 'countdown')) U.confirm('Quitter la course ?', 'Tu pourras la reprendre depuis l’écran « Course de problèmes » tant qu’elle n’est pas finie.', 'Quitter', 'Rester', go, null, true);
      else go();
    }

    function openSettings() {
      if (!st) return;
      var set = { cats: st.cats.slice(), diffs: st.diffs.slice(), duration: st.duration };
      var node = U.el('div'), cats = U.el('div'), diffs = U.el('div'), dur = U.el('div'), count = U.el('p', 'hint');
      node.appendChild(U.el('h3', null, 'Catégories')); node.appendChild(cats);
      node.appendChild(U.el('h3', null, 'Difficulté')); node.appendChild(diffs);
      node.appendChild(U.el('h3', null, 'Durée')); node.appendChild(dur);
      node.appendChild(count);
      function upd() { count.textContent = countText(RaceRoom.pool(puzzles, set).length); }
      buildFilters(cats, diffs, dur, set, upd);
      upd();
      U.dialog({ title: 'Réglages de la course', node: node, buttons: [{ label: 'Annuler' }, { label: 'Valider', primary: true, keep: true, fn: function (h) {
        var pool = RaceRoom.pool(puzzles, set);
        if (!pool.length) { U.toast('Aucun problème ne correspond à ces choix.'); return; }
        h.close(true);
        send({ t: 'settings', cats: set.cats, diffs: set.diffs, duration: set.duration, pool: pool });
      } }] });
    }

    session = new Net.Session({
      code: sess.code, cid: cid, name: sess.name, role: sess.role, prefix: PREFIX,
      mode: mode, lastState: sess.lastState || null, share: Live.enabled,
      makeRoom: function (p) { return new RaceRoom({ code: p.code, send: p.send, restore: p.restore, settings: sess.settings, pool: sess.pool }); },
      on: {
        state: apply,
        error: function (msg) { U.toast(msg); },
        reject: function (msg) { stat.reject(msg, opened); if (!opened) failed(msg); else U.toast(msg); },
        status: function (e) {
          if (!alive) return;
          if (e.kind === 'online') stat.ok(e.role || (session.isHost() ? 'host' : 'guest'));
          if (e.kind === 'reconnecting') { stat.error(e.reason, opened); connErr = e.reason || 'reconnexion'; render(); }
          else if (e.kind === 'failed') { stat.error(e.reason, opened); failed(e.reason); }
          else if (e.kind === 'online' && opened) { connErr = null; render(); }
        }
      }
    });
    active = {
      stop: stop, quit: quit, render: render,
      onSquare: onSquare,
      start: function () { send({ t: 'start' }); },
      skip: function () { if (cur && cur.state === 'playing' && phase() === 'run') { U.fx('warn'); answer(false); } },
      settings: openSettings,
      code: function () { showCode(session.code); }
    };
    session.open(mode);
  }

  function layout() {
    if (!boardInst) return;
    U.layoutSideBoard(boardInst, 'scr-race', { port: 300, land: 70 });
  }

  R.quit = function () { if (active) active.quit(); else App.show('race-setup'); };

  R.initScreen = function () {
    U.on($('rc-code'), 'input', function () {
      var v = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (v !== this.value) this.value = v;
    });
    U.on($('rc-create'), 'click', create);
    U.on($('rc-join'), 'click', function () { join('player'); });
    U.on($('rc-watch'), 'click', function () { join('spectator'); });
    boardInst = new Board($('rcg-board'));
    boardInst.onSquare = function (i) { if (active) active.onSquare(i); };
    U.on($('rcg-back'), 'click', R.quit);
    U.on($('rcg-start'), 'click', function () { if (active) active.start(); });
    U.on($('rcg-skip'), 'click', function () { if (active) active.skip(); });
    U.on($('rcg-settings'), 'click', function () { if (active) active.settings(); });
    U.on($('rcg-code'), 'click', function () { if (active) active.code(); });
    U.on($('rcg-rules'), 'click', function () { Rules.dialog('race'); });
    window.addEventListener('resize', function () { if (U.hasClass($('scr-race'), 'active')) { layout(); if (active) active.render(); } }, false);
  };

  window.Race = R;
})();
