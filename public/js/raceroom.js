/* Course de problèmes privée : salle côté hôte (arbitre) et filtres de problèmes. ES5, sans réseau ni DOM ; utilisée par
 * l'hôte via net.js (opts.makeRoom, préfixe de salle propre) et testée sous Node. Même principe que room.js /
 * multiroom.js : participants identifiés par un identifiant client persistant (cid, jamais diffusé), état complet
 * diffusé à chaque changement, reprise par un autre appareil (bascule d'hôte) à partir du dernier état reçu.
 *
 * Déroulement : salon (« lobby ») → le créateur lance la course → compte à rebours → course chronométrée → terminée
 * (on peut relancer une manche). Tout le monde reçoit la même suite de problèmes (`order`, ids de
 * public/data/puzzles.json, mélangée à chaque manche) ; chacun avance à son rythme : un problème résolu = 1 point, une
 * erreur (ou « Passer ») fait perdre le problème et passe au suivant. Les temps sont diffusés en relatif (« dans N ms »)
 * car les horloges des appareils diffèrent. La phase est déduite de l'heure de l'hôte : n'importe quel participant
 * envoie `tick` quand son minuteur arrive à zéro, pour que l'hôte diffuse le classement final. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./livedata.js'));
  else root.RaceRoom = factory(root.LiveData);
})(this, function (LiveData) {
  'use strict';

  var DIFFICULTIES = ['facile', 'moyen', 'difficile'];
  var DURATIONS = [60, 120, 180, 300];           // secondes
  var COUNTDOWN = 3000, GRACE = 2500, MAX_PLAYERS = 12, MAX_POOL = 3000;

  function isArray(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function clean(n, def) {
    n = String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').replace(/^\s+|\s+$/g, '').slice(0, 20);
    return n || def;
  }
  function fail(message) { var e = new Error(message); e.userMessage = message; return e; }

  /* ---------- Filtres (partagés avec l'écran de réglages) ---------- */
  // Catégories d'un problème, nettoyées : `category` peut être un texte ou une liste de textes.
  function categoriesOf(p) {
    var raw = p.category == null ? [] : (isArray(p.category) ? p.category : [p.category]), out = [];
    raw.forEach(function (c) { c = trim(c); if (c) out.push(c); });
    return out;
  }

  // Réglages nettoyés : cats (minuscules, sans doublon), diffs (parmi DIFFICULTIES), duration (parmi DURATIONS).
  // Liste vide = pas de filtre.
  function cleanSettings(s) {
    s = s || {};
    var cats = [], diffs = [];
    (isArray(s.cats) ? s.cats : []).forEach(function (c) {
      c = trim(c).toLowerCase().slice(0, 60);
      if (c && cats.indexOf(c) < 0 && cats.length < 50) cats.push(c);
    });
    (isArray(s.diffs) ? s.diffs : []).forEach(function (d) { if (DIFFICULTIES.indexOf(d) >= 0 && diffs.indexOf(d) < 0) diffs.push(d); });
    var duration = Number(s.duration);
    if (DURATIONS.indexOf(duration) < 0) duration = 180;
    return { cats: cats, diffs: diffs, duration: duration };
  }

  // Un problème correspond s'il a au moins une des catégories choisies ET une des difficultés choisies.
  function matches(p, settings) {
    var s = cleanSettings(settings);
    if (s.cats.length) {
      var mine = categoriesOf(p).map(function (c) { return c.toLowerCase(); }), ok = false, i;
      for (i = 0; i < mine.length; i++) if (s.cats.indexOf(mine[i]) >= 0) { ok = true; break; }
      if (!ok) return false;
    }
    if (s.diffs.length && s.diffs.indexOf(p.difficulty) < 0) return false;
    return true;
  }

  // Ids des problèmes jouables (au moins un coup à trouver) qui correspondent aux réglages.
  function pool(puzzles, settings) {
    var out = [];
    (puzzles || []).forEach(function (p) {
      if (p && p.id && p.fen && isArray(p.solution) && p.solution.length && matches(p, settings)) out.push(String(p.id));
    });
    return out;
  }

  function shuffle(list, rnd) {
    var a = list.slice(), i, j, t;
    rnd = rnd || Math.random;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function cleanPool(list) {
    var out = [], seen = {};
    (isArray(list) ? list : []).forEach(function (id) {
      id = String(id == null ? '' : id).slice(0, 40);
      if (id && !seen[id] && out.length < MAX_POOL) { seen[id] = true; out.push(id); }
    });
    return out;
  }

  /* ---------- Salle ---------- */
  // opts : { code, send(cid, msg), now(), rnd(), settings: {cats, diffs, duration}, pool: [ids], restore: {state} }
  // Un état restauré peut porter `_at` (heure locale de réception, posée par le client) pour recaler les minuteurs.
  function RaceRoom(opts) {
    var r = opts.restore && opts.restore.state;
    this.code = opts.code;
    this.send = opts.send;
    this.now = opts.now || function () { return new Date().getTime(); };
    this.rnd = opts.rnd || Math.random;
    this.players = [];                  // {name, cid|null, score, idx, errors, lastAt, owner}
    this.spectators = {};
    this.conns = {};
    this.v = 1;
    this.epoch = 0;
    this.round = 0;
    this.startAt = null; this.endAt = null;
    this.lastPhase = 'lobby';
    this.gid = r && r.gid ? r.gid : LiveData.newGid();   // identifiant aléatoire pour le direct (stable lors d'une bascule d'hôte)
    if (r) this._restore(r);
    else {
      this.settings = cleanSettings(opts.settings);
      this.pool = cleanPool(opts.pool);
      this.order = this.pool.slice();
    }
  }

  RaceRoom.prototype._restore = function (s) {
    var now = this.now(), elapsed = typeof s._at === 'number' ? Math.max(0, now - s._at) : 0;
    this.settings = cleanSettings(s);
    this.order = cleanPool(s.order);
    this.pool = this.order.slice();
    this.round = s.round || 0;
    if (s.phase === 'countdown' || s.phase === 'run') {
      this.startAt = now + (s.startIn || 0) - elapsed;
      this.endAt = now + (s.left || 0) - elapsed;
    } else if (s.phase === 'over') {
      this.startAt = now - this.settings.duration * 1000; this.endAt = now;
    }
    this.lastPhase = s.phase || 'lobby';
    var self = this;
    (s.players || []).forEach(function (p, i) {
      self.players.push({ name: clean(p.name, 'Joueur'), cid: null, score: p.score || 0, idx: p.idx || 0, errors: p.errors || 0,
        lastAt: p.lastAt || 0, owner: s.owner === i, share: !!s.shares && s.shares[i] === true });
    });
    this.epoch = (s.epoch || 0) + 1;
    this.v = (s.v || 1) + 1;
  };

  RaceRoom.prototype.seatOf = function (cid) {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].cid === cid) return i;
    return null;
  };

  RaceRoom.prototype._allDone = function () {
    var any = false, i;
    for (i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (p.idx < this.order.length && p.cid && this.conns[p.cid]) return false;
      if (p.idx >= this.order.length) any = true;
    }
    return any;
  };

  RaceRoom.prototype.phase = function () {
    if (this.startAt == null) return 'lobby';
    var now = this.now();
    if (now < this.startAt) return 'countdown';
    if (now >= this.endAt || this._allDone()) return 'over';
    return 'run';
  };

  RaceRoom.prototype._owner = function () {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].owner) return i;
    return null;
  };

  // Classement : score décroissant, puis le premier arrivé à ce score, puis le moins d'erreurs.
  RaceRoom.prototype.ranking = function () {
    var ps = this.players, idx = ps.map(function (p, i) { return i; });
    idx.sort(function (a, b) {
      var A = ps[a], B = ps[b];
      if (A.score !== B.score) return B.score - A.score;
      if (A.score && A.lastAt !== B.lastAt) return A.lastAt - B.lastAt;
      if (A.errors !== B.errors) return A.errors - B.errors;
      return a - b;
    });
    return idx;
  };

  RaceRoom.prototype.stateFor = function (cid) {
    var self = this, k, spectators = 0, now = this.now(), phase = this.phase();
    var shares = this.players.map(function (p) { return p.share === true; });
    for (k in this.spectators) if (this.conns[k]) spectators++;
    return {
      code: this.code, v: this.v, epoch: this.epoch, round: this.round, phase: phase,
      // direct (admin) : `live` = tous les joueurs ont accepté le partage (envoyé sans aucun nom, par l'hôte seul)
      gid: this.gid, live: shares.length > 0 && shares.indexOf(false) < 0, shares: shares,
      startIn: this.startAt != null ? Math.max(0, this.startAt - now) : 0,
      left: this.startAt != null && phase !== 'over' ? Math.max(0, this.endAt - now) : 0,
      cats: this.settings.cats.slice(), diffs: this.settings.diffs.slice(), duration: this.settings.duration,
      order: this.order.slice(),
      you: this.seatOf(cid), owner: this._owner(), spectators: spectators,
      players: this.players.map(function (p) {
        return { name: p.name, score: p.score, idx: p.idx, errors: p.errors, lastAt: p.lastAt, connected: !!p.cid && !!self.conns[p.cid] };
      }),
      ranking: this.ranking()
    };
  };

  RaceRoom.prototype._bump = function () {
    this.v++;
    this.lastPhase = this.phase();
    for (var cid in this.conns) this.send(cid, { t: 'state', state: this.stateFor(cid) });
  };

  RaceRoom.prototype._fail = function (cid, message) {
    this.send(cid, { t: 'error', message: message });
    this.send(cid, { t: 'state', state: this.stateFor(cid) });
  };

  RaceRoom.prototype._nameTaken = function (name, except) {
    for (var i = 0; i < this.players.length; i++) if (i !== except && this.players[i].name === name) return true;
    return false;
  };

  // msg : {name, role:'player'|'spectator', share: accepte le partage en direct}
  RaceRoom.prototype.hello = function (cid, msg) {
    var role = msg.role === 'spectator' ? 'spectator' : 'player';
    var name = clean(msg.name, role === 'player' ? 'Joueur' : 'Spectateur');
    var seat = this.seatOf(cid), i;
    if (role === 'player') {
      // Place restaurée après une bascule d'hôte (ou joueur revenu) : même nom, place sans appareil connecté
      if (seat === null) for (i = 0; i < this.players.length; i++) {
        var p = this.players[i];
        if (p.name === name && (p.cid === null || !this.conns[p.cid])) { seat = i; break; }
      }
      if (seat === null) {
        if (this.players.length >= MAX_PLAYERS) {
          this.send(cid, { t: 'reject', message: 'Cette course est complète (' + MAX_PLAYERS + ' joueurs). Tu peux la regarder en spectateur.' });
          return false;
        }
        var base = name, n = 2;
        while (this._nameTaken(name, -1)) name = base.slice(0, 17) + ' ' + (n++);
        this.players.push({ name: name, cid: cid, score: 0, idx: 0, errors: 0, lastAt: 0, owner: this._owner() === null, share: msg.share === true });
      } else {
        this.players[seat].cid = cid;
        // Consentement au direct : conservé si une reconnexion ne le renvoie pas
        if (typeof msg.share === 'boolean') this.players[seat].share = msg.share;
      }
      delete this.spectators[cid];
    } else {
      if (seat !== null) this._removeIfLobby(seat);
      this.spectators[cid] = { name: name };
    }
    this.conns[cid] = true;
    this._bump();
    return true;
  };

  // Dans le salon, un joueur parti libère sa place (pour garder une liste propre) ; en course, il reste classé.
  RaceRoom.prototype._removeIfLobby = function (seat) {
    if (this.phase() !== 'lobby') return;
    var wasOwner = this.players[seat].owner;
    this.players.splice(seat, 1);
    if (wasOwner && this.players.length) this.players[0].owner = true;
  };

  RaceRoom.prototype.leave = function (cid) {
    if (!this.conns[cid]) return;
    delete this.conns[cid];
    delete this.spectators[cid];
    var seat = this.seatOf(cid);
    if (seat !== null) this._removeIfLobby(seat);
    this._bump();
  };

  // Le créateur lance ; s'il n'est plus connecté, n'importe quel joueur peut le faire.
  RaceRoom.prototype._canLead = function (seat) {
    var o = this._owner();
    if (seat === null) return false;
    if (o === null || o === seat) return true;
    var op = this.players[o];
    return !(op.cid && this.conns[op.cid]);
  };

  RaceRoom.prototype.handle = function (cid, msg) {
    if (!this.conns[cid] || !msg) return;
    var seat = this.seatOf(cid), phase = this.phase();
    try {
      if (msg.t === 'tick') {
        if (phase !== this.lastPhase) this._bump();
        return;
      }
      if (seat === null) throw fail('Tu regardes cette course en spectateur');
      if (msg.t === 'start') {
        if (phase === 'countdown' || phase === 'run') throw fail('La course est déjà lancée');
        if (!this._canLead(seat)) throw fail('Seul le créateur de la course peut la lancer');
        if (!this.pool.length) throw fail('Aucun problème ne correspond à ces réglages');
        this.round++;
        this.order = shuffle(this.pool, this.rnd);
        this.players.forEach(function (p) { p.score = 0; p.idx = 0; p.errors = 0; p.lastAt = 0; });
        this.startAt = this.now() + COUNTDOWN;
        this.endAt = this.startAt + this.settings.duration * 1000;
      } else if (msg.t === 'settings') {
        if (phase === 'countdown' || phase === 'run') throw fail('Impossible pendant la course');
        if (!this._canLead(seat)) throw fail('Seul le créateur de la course peut changer les réglages');
        var p2 = cleanPool(msg.pool);
        if (!p2.length) throw fail('Aucun problème ne correspond à ces réglages');
        this.settings = cleanSettings(msg);
        this.pool = p2;
        this.order = p2.slice();
      } else if (msg.t === 'answer') {
        var me = this.players[seat], now = this.now();
        if (Number(msg.r) !== this.round) return;                      // réponse d'une manche précédente
        if (this.startAt == null || now < this.startAt || now > this.endAt + GRACE) throw fail('La course n’est pas en cours');
        if (Number(msg.i) !== me.idx) return;                           // doublon (renvoi après reconnexion)
        if (me.idx >= this.order.length) return;
        me.idx++;
        if (msg.ok === true) { me.score++; me.lastAt = Math.min(now, this.endAt) - this.startAt; }
        else me.errors++;
      } else return;
      this._bump();
    } catch (e) {
      if (e && e.userMessage) this._fail(cid, e.userMessage); else throw e;
    }
  };

  RaceRoom.prototype.destroy = function () { this.conns = {}; };

  RaceRoom.DIFFICULTIES = DIFFICULTIES;
  RaceRoom.DURATIONS = DURATIONS;
  RaceRoom.COUNTDOWN = COUNTDOWN;
  RaceRoom.MAX_PLAYERS = MAX_PLAYERS;
  RaceRoom.categoriesOf = categoriesOf;
  RaceRoom.cleanSettings = cleanSettings;
  RaceRoom.matches = matches;
  RaceRoom.pool = pool;
  RaceRoom.shuffle = shuffle;
  return RaceRoom;
});
