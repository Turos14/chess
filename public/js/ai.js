/* Partie contre l'IA (Stockfish, calibré approximativement sur l'Elo visé — voir engineStrength.js).
 * Classement Elo : en classique uniquement, la partie compte pour le joueur humain, contre la note du
 * niveau choisi (Hulotte n’a pas de classement) — voir Elo.applyVsFixed. En 960, Horde, Sprint des rois
 * et Roi au centre, aucune partie contre l’IA ne compte.
 * Mode « Imitation » (case à cocher) : à chaque coup, Hulotte tire dans 90 % des cas un coup pondéré par
 * sa fréquence dans les parties jouées sur cet appareil (journal automatique « gamebook » de gameview.js,
 * plus les parties enregistrées — gamebook.js), sinon (10 %, ou position inconnue de la base) le coup du
 * moteur. Ces parties ne comptent jamais pour l’Elo. */
(function () {
  'use strict';
  var form, colorSeg, eloInput, nameInput, variantCtl, bookBox, cfgSaved;

  function init() {
    cfgSaved = U.store.get('ai-cfg', { name: '', color: 'w' });
    nameInput = U.$('ai-name');
    nameInput.value = cfgSaved.name;
    eloInput = U.$('ai-elo');

    function prefill() {
      var n = nameInput.value.replace(/^\s+|\s+$/g, '');
      var p = n && Elo.player(U.store.get('elo', Elo.newDb()), n);
      eloInput.value = p ? p.rating : (eloInput.value || Elo.DEFAULT_RATING);
    }
    U.on(nameInput, 'blur', prefill);
    prefill();

    colorSeg = U.segmented(U.$('ai-color'), [
      { v: 'w', label: 'Blancs' }, { v: 'b', label: 'Noirs' }, { v: 'r', label: 'Au hasard' }
    ], cfgSaved.color || 'w');
    variantCtl = U.variantControl(U.$('ai-960'), cfgSaved.variant || (cfgSaved.c960 ? '960' : 'classic'));
    bookBox = U.checkbox('Imitation : 90 % des coups tirés des parties jouées sur cet appareil (enregistrées ou non), 10 % du moteur (et moteur si la position est inconnue)', !!cfgSaved.book);
    U.$('ai-book').appendChild(bookBox);
    form = new TimeForm(U.$('ai-tf'), { key: 'tc-ai', allowNone: true, defaults: { on: false } });
    U.soundControl(U.$('ai-sound'));

    U.on(U.$('ai-start'), 'click', function () {
      if (!Engine.supported()) { U.toast('Ce navigateur ne permet pas de lancer Hulotte (Web Worker indisponible).'); return; }
      var color = colorSeg.get();
      if (color === 'r') color = (Math.random() < 0.5) ? 'w' : 'b';
      var elo = Math.round(Number(eloInput.value));
      if (!isFinite(elo)) elo = Elo.DEFAULT_RATING;
      elo = Math.min(Elo.MAX_RATING, Math.max(Elo.MIN_RATING, elo));
      var cfg = { name: nameInput.value.replace(/^\s+|\s+$/g, '') || 'Vous', elo: elo, color: color, tc: form.get(), variant: variantCtl.get(), book: bookBox.input.checked };
      U.store.set('ai-cfg', { name: cfg.name, color: colorSeg.get(), variant: cfg.variant, book: cfg.book });
      start(cfg);
    });
  }

  function start(cfg) {
    var game = U.gameForVariant(cfg.variant);
    var clock = cfg.tc.enabled ? new ChessClock(cfg.tc) : null;
    var over = null, paused = false, thinking = false, destroyed = false, engineHandle = null, bookTimer = null;
    var book = null;
    if (cfg.book && window.GameBook) {
      // Base = parties jouées sur cet appareil (journal automatique « gamebook », voir gameview.js)
      // + parties enregistrées, dédoublonnées par position de départ et suite de coups.
      var seen = {}, merged = [];
      [U.store.get('gamebook', []), U.store.get('records', [])].forEach(function (list) {
        (list || []).forEach(function (r) {
          if (!r || !r.startFen || !r.moves) return;
          var k = r.startFen + '|' + r.moves.map(function (m) { return m.from + m.to + (m.promo || ''); }).join(' ');
          if (!seen[k]) { seen[k] = 1; merged.push(r); }
        });
      });
      book = window.GameBook.build(merged);
    }
    var aiColor = Chess.other(cfg.color);
    var names = {};
    names[cfg.color] = cfg.name;
    names[aiColor] = cfg.book ? 'Hulotte (imitation)' : 'Hulotte (' + cfg.elo + ')';

    function finish(result, reason, winner) {
      if (over) return;
      over = { over: true, result: result, reason: reason, winner: winner };
      if (clock) clock.pause();
      GameView.refresh();
    }
    function flag(color) { finish(color === 'w' ? '0-1' : '1-0', 'timeout', Chess.other(color)); }
    function afterMove() {
      if (clock) { if (game.history.length === 1) clock.start('b'); else clock.press(); }
      if (game.status().over && clock) clock.pause();
    }

    var ctrl = {
      mode: 'ai', game: game, clock: clock, names: names,
      view: { mode: cfg.color === 'b' ? 'black' : 'white', faceToFace: false },
      pausable: !!clock,
      canMove: function (color) { return !over && !paused && !thinking && color === cfg.color && !game.status().over && game.turn() === color; },
      attemptMove: function (from, to, promo) {
        if (!ctrl.canMove(game.turn())) return;
        if (clock && clock.check()) { flag(clock.flagged); return; }
        var rec = game.move(from, to, promo);
        if (!rec) return;
        U.fx('move');
        afterMove();
        GameView.refresh();
        if (!game.status().over) askEngine();
      },
      getResult: function () {
        if (over) return over;
        var st = game.status();
        return st.over ? st : null;
      },
      onClockTick: function () {
        if (clock && !over) { var f = clock.check(); if (f) flag(f); }
      },
      // Classique contre Hulotte : comptabilisée pour le joueur (s’il a donné son nom), contre la note du niveau.
      trackElo: function () { return !cfg.book && cfg.variant !== '960' && !U.variantNoElo(cfg.variant) && cfg.name !== 'Vous'; },
      eloAi: function () { return cfg.book ? null : { name: cfg.name, oppRating: cfg.elo, color: cfg.color }; },
      head: function () {
        var s = 'Contre Hulotte (' + (cfg.book ? 'imitation' : cfg.elo) + ')' + (U.variantLabel(cfg.variant) ? ' · ' + U.variantLabel(cfg.variant) : '') + ' · ' + TimeForm.describe(cfg.tc) + (paused ? ' · PAUSE' : '');
        return thinking ? s + ' · Hulotte réfléchit…' : s;
      },
      status: function (color) {
        var res = ctrl.getResult();
        if (res) return res.winner === color ? 'Vainqueur' : (res.winner ? '' : 'Nulle');
        if (color === aiColor && thinking) return 'Réflexion…';
        if (game.turn() !== color) return '';
        return game.inCheck() ? 'Échec !' : 'À jouer';
      },
      onPause: function () {
        if (!clock || !clock.running) { U.toast('La pendule démarre au premier coup des Blancs'); return; }
        clock.pause(); paused = true; GameView.refresh();
        var node = U.el('div'), sc = U.el('div');
        node.appendChild(U.el('h3', null, 'Alertes'));
        node.appendChild(sc);
        U.soundControl(sc);
        U.dialog({
          title: 'Pause', node: node,
          buttons: [{ label: 'Reprendre', primary: true, fn: function () { paused = false; clock.resume(); U.fx('tap'); GameView.refresh(); } }]
        });
      },
      menuItems: function () {
        var items = [];
        items.push({ label: 'Niveau de Hulotte (' + cfg.elo + ')', fn: function () { changeElo(); } });
        if (!ctrl.getResult()) {
          items.push({ label: 'Abandonner', danger: true, fn: function () {
            U.confirm('Abandonner ?', 'Tu perdras la partie contre Hulotte.', 'Abandonner', 'Annuler',
              function () { finish(cfg.color === 'w' ? '0-1' : '1-0', 'resign', aiColor); });
          } });
        } else {
          items.push({ label: 'Revanche', fn: function () { destroyEngine(); start(cfg); } });
          items.push({ label: 'Revanche, couleurs inversées', fn: function () {
            destroyEngine();
            start({ name: cfg.name, elo: cfg.elo, color: Chess.other(cfg.color), tc: cfg.tc, variant: cfg.variant });
          } });
        }
        return items;
      },
      quit: function () { destroyEngine(); GameView.close(); App.show('partie'); }
    };

    // Change le niveau de l'IA en cours de partie : s'applique à partir du prochain coup qu'elle joue.
    function changeElo() {
      var node = U.el('div');
      var input = U.el('input', 'num');
      input.type = 'number'; input.min = Elo.MIN_RATING; input.max = Elo.MAX_RATING;
      input.value = cfg.elo; input.style.width = '100%'; input.setAttribute('inputmode', 'numeric');
      node.appendChild(input);
      node.appendChild(U.el('p', 'hint', 'S’applique au prochain coup de Hulotte.'));
      U.dialog({
        title: 'Niveau de Hulotte', node: node,
        buttons: [
          { label: 'Annuler' },
          { label: 'Valider', primary: true, fn: function () {
            var v = Math.round(Number(input.value));
            if (!isFinite(v)) return;
            cfg.elo = Math.min(Elo.MAX_RATING, Math.max(Elo.MIN_RATING, v));
            names[aiColor] = cfg.book ? 'Hulotte (imitation)' : 'Hulotte (' + cfg.elo + ')';
            if (engineHandle) engineHandle.setStrength(cfg.elo);
            GameView.refresh();
            U.toast('Niveau de Hulotte : ' + cfg.elo);
          } }
        ]
      });
    }

    function destroyEngine() {
      destroyed = true;
      if (bookTimer) { clearTimeout(bookTimer); bookTimer = null; }
      if (engineHandle) { engineHandle.destroy(); engineHandle = null; }
    }

    // Repli des variantes (Horde, Sprint, Roi au centre) si le moteur ne renvoie rien d’exploitable ou
    // un coup illégal dans ces règles : meilleur coup légal immédiat (gain par la variante, capture,
    // avancée du roi en Sprint / arrivée au centre en Roi au centre). Jamais de partie bloquée.
    function fallbackMove() {
      var lm = game.legalMoves(), best = null, bestScore = -1e9, i;
      for (i = 0; i < lm.length; i++) {
        var t = Chess.replay(game.startFen, game.history, game.variant);
        if (!t || !t.move(lm[i].from, lm[i].to, lm[i].promo)) continue;
        var st = t.status(), score;
        if (st.over) score = st.winner === aiColor ? 10000 : (st.winner ? -10000 : 0);
        else {
          var m = Chess.material(t.board());
          score = (aiColor === 'w' ? m.diff : -m.diff) * 10 + (lm[i].cap ? 2 : 0);
          if (game.variant === 'racing' && lm[i].piece === aiColor + 'K') score += (aiColor === 'w' ? 7 - (lm[i].to >> 3) : (lm[i].to >> 3)) * 3;
          if (game.variant === 'koth' && lm[i].piece === aiColor + 'K' && (lm[i].to === 27 || lm[i].to === 28 || lm[i].to === 35 || lm[i].to === 36)) score += 10000;
        }
        if (score > bestScore) { bestScore = score; best = lm[i]; }
      }
      return best;
    }

    function variantCode() {
      if (game.variant) return game.variant;
      if (game.chess960) return '960o';
      return game.startFen && game.startFen !== Chess.START ? '960' : 'classic';
    }

    // Coup d’Hulotte : en mode imitation, tirage dans la base de tes parties (90 %) ou repli moteur ;
    // sinon toujours le moteur (voir askEngineViaEngine).
    function askEngine() {
      if (destroyed || over || game.turn() !== aiColor) return;
      if (book) {
        var legalUcis = game.legalMoves().map(function (m) { return Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promo ? m.promo.toLowerCase() : ''); });
        var choice = window.GameBook.pick(book, variantCode(), game.fen(), legalUcis, Math.random);
        if (choice.source === 'book') {
          thinking = true;
          GameView.refresh();
          bookTimer = setTimeout(function () {
            bookTimer = null;
            if (destroyed || over || !thinking || game.turn() !== aiColor) return;
            thinking = false;
            var mm = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(choice.uci);
            var recB = mm && game.move(mm[1], mm[2], mm[3] || null);
            if (!recB) { askEngineViaEngine(); return; }
            U.fx('move');
            afterMove();
            GameView.refresh();
          }, 500 + Math.random() * 700);
          return;
        }
      }
      askEngineViaEngine();
    }

    function askEngineViaEngine() {
      if (destroyed || over || game.turn() !== aiColor) return;
      thinking = true;
      GameView.refresh();
      function go() {
        // Filet anti-blocage des variantes : si le moteur ne répond pas (ou plante en silence, possible
        // sans roi blanc en Horde), on joue le repli au bout de 6 s au lieu de rester bloqué à « Réflexion… ».
        var settled = false;
        var timer = game.variant ? setTimeout(function () {
          if (settled || destroyed || over) return;
          settled = true; thinking = false;
          if (clock && clock.check()) { flag(clock.flagged); GameView.refresh(); return; }
          var fb = fallbackMove();
          var rec2 = fb && game.move(fb.from, fb.to, fb.promo ? fb.promo.toLowerCase() : null);
          if (rec2) { U.fx('move'); afterMove(); } else U.toast('Hulotte n’a pas trouvé de coup.');
          GameView.refresh();
        }, 6000) : null;
        engineHandle.bestMove(game.fen(), function (mv) {
          if (settled) return;   // réponse arrivée après le délai : le repli a déjà joué
          settled = true;
          if (timer) clearTimeout(timer);
          if (destroyed || over) return;
          thinking = false;
          if (clock && clock.check()) { flag(clock.flagged); return; }
          var rec = mv && game.move(mv.from, mv.to, mv.promo);
          if (!rec && game.variant) {
            var fb = fallbackMove();
            if (fb) rec = game.move(fb.from, fb.to, fb.promo ? fb.promo.toLowerCase() : null);
          }
          if (!rec) { U.toast('Hulotte n’a pas trouvé de coup.'); GameView.refresh(); return; }
          U.fx('move');
          afterMove();
          GameView.refresh();
        }, game.variant);
      }
      if (engineHandle) { go(); return; }
      Engine.create(function (err, h) {
        if (destroyed) { if (h) h.destroy(); return; }
        if (err) { thinking = false; U.toast(err.message); GameView.refresh(); return; }
        engineHandle = h;
        h.setStrength(cfg.elo);
        go();
      });
    }

    GameView.open(ctrl);
    if (cfg.book && book && !book.games) U.toast('Aucune partie jouée pour le moment : Hulotte jouera avec le moteur.');
    if (game.turn() === aiColor) askEngine();   // l'IA a les Blancs : premier coup automatique
  }

  window.AI = { init: init, start: start };
})();
