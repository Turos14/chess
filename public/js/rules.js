/* Règles du jeu et de l'appli : textes (docs/regles-appli-echecs.pdf) et affichage. ES5.
 * Rules.mount(el) remplit l'écran « Règles » (sections repliables) ; Rules.dialog(id) montre une section dans une
 * fenêtre (menu d'une partie en cours : l'écran de partie reste en dessous, pendule comprise) ;
 * Rules.sectionFor(ctrl) donne la section de la variante jouée. Contenu d'une section : liste de blocs
 * ['h', titre] | ['p', texte] | ['ul', [textes]] | ['table', [[pièce, déplacement], …]]. */
(function () {
  'use strict';
  var R = window.Rules = {};

  var SECTIONS = [
    { id: 'classic', title: 'Échecs classiques', blocks: [
      ['p', 'Deux joueurs, les Blancs et les Noirs, jouent chacun leur tour ; les Blancs commencent. Le but est de mettre le roi adverse échec et mat : il est attaqué et aucun coup ne peut le sauver.'],
      ['h', 'Déplacement des pièces'],
      ['table', [
        ['Roi', 'D’une case dans toutes les directions. Jamais sur une case attaquée.'],
        ['Dame', 'D’autant de cases que voulu, en ligne droite ou en diagonale, sans sauter de pièce.'],
        ['Tour', 'D’autant de cases que voulu, horizontalement ou verticalement.'],
        ['Fou', 'D’autant de cases que voulu en diagonale ; il reste toujours sur sa couleur de case.'],
        ['Cavalier', 'En « L » : deux cases dans une direction puis une sur le côté. Seul à pouvoir sauter les autres pièces.'],
        ['Pion', 'Avance d’une case (deux depuis sa case de départ si elles sont libres), prend en diagonale vers l’avant, ne recule jamais.']
      ]],
      ['p', 'On prend une pièce adverse en arrivant sur sa case. On ne prend jamais une pièce de son camp.'],
      ['h', 'Coups spéciaux'],
      ['ul', [
        'Roque : le roi va de deux cases vers une tour, qui passe de l’autre côté du roi. Interdit si le roi ou cette tour a déjà bougé, si une pièce est entre eux, si le roi est en échec ou traverse ou atteint une case attaquée. Dans l’appli : touche le roi puis sa case d’arrivée.',
        'Prise en passant : quand un pion adverse avance de deux cases et arrive à côté d’un de tes pions, tu peux le prendre comme s’il n’avait avancé que d’une case, mais uniquement au coup suivant.',
        'Promotion : un pion qui atteint la dernière rangée devient dame, tour, fou ou cavalier, au choix.'
      ]],
      ['h', 'Échec'],
      ['p', 'Un roi attaqué est en échec : il faut parer tout de suite (bouger le roi, prendre la pièce qui attaque ou s’interposer). Un coup qui met ou laisse son propre roi en échec est interdit : l’appli ne le propose pas.']
    ] },
    { id: 'end', title: 'Fins de partie et nulles', blocks: [
      ['table', [
        ['Échec et mat', 'Le joueur au trait est en échec et n’a aucun coup légal : il perd.'],
        ['Pat', 'Le joueur au trait n’est pas en échec mais n’a aucun coup légal : nulle.'],
        ['Matériel insuffisant', 'Plus assez de pièces pour mater (roi contre roi, roi + fou ou cavalier contre roi…) : nulle automatique.'],
        ['Triple répétition', 'La même position (même trait, mêmes droits de roque et de prise en passant) se répète trois fois : nulle automatique.'],
        ['50 coups', '50 coups de chaque camp sans prise ni coup de pion : nulle automatique.'],
        ['Accord mutuel', 'Un joueur propose la nulle, l’autre accepte. Proposer alors que l’adversaire a déjà proposé vaut acceptation.'],
        ['Abandon', 'Menu → « Abandonner » : l’autre joueur gagne.'],
        ['Temps écoulé', 'La pendule d’un joueur atteint zéro : l’autre gagne.']
      ]],
      ['p', 'Différences avec les règles officielles (FIDE) : l’appli déclare la nulle toute seule à la triple répétition et aux 50 coups (en tournoi il faut la réclamer), et le temps écoulé donne toujours la victoire à l’adversaire, même s’il n’a plus de quoi mater.']
    ] },
    { id: 'clock', title: 'Pendule', blocks: [
      ['ul', [
        'Chaque joueur a un temps de base et, éventuellement, un incrément : quelques secondes ajoutées après chacun de ses coups.',
        'Seule la pendule du joueur au trait tourne. En ligne, elle démarre après le premier coup des Blancs.',
        'Alerte sonore et vibrations sous 10 secondes.',
        'En partie locale, la pause arrête les deux pendules. En ligne, il n’y a pas de pause ; si l’hôte se déconnecte, la pendule est figée le temps de la bascule vers un autre appareil.',
        'L’écran « Pendule » seul sert pour une partie sur un vrai échiquier : il ne contrôle pas les coups.'
      ]]
    ] },
    { id: '960', title: 'Fischer 960 (version de l’appli)', blocks: [
      ['ul', [
        'Les pièces de la première rangée sont placées au hasard : fous sur des cases de couleurs différentes, roi entre les deux tours. Les pions restent à leur place habituelle.',
        'Particularité de l’appli : le placement est tiré séparément pour chaque camp (Blancs et Noirs n’ont pas forcément la même disposition) et le roque est interdit pendant toute la partie.',
        'Option « 960+ » : le 960 officiel — même placement pour les deux camps et roque autorisé (touche le roi puis sa case d’arrivée ou la tour).',
        'Toutes les autres règles (prise en passant, promotion, nulles, pendule) sont celles des échecs classiques.'
      ]],
      ['p', 'Dans le Fischer 960 officiel, les deux camps ont la même disposition en miroir et le roque existe.']
    ] },
    { id: 'horde', title: 'Horde', blocks: [
      ['ul', [
        'Les Blancs n’ont pas de roi : 36 pions, sur les trois premières rangées et en b5, c5, f5 et g5. Les Noirs ont leur armée complète (roi, dame, tours, fous, cavaliers et 8 pions), placement classique. Les Blancs jouent en premier.',
        'Les Noirs gagnent en capturant tous les pions blancs. Les Blancs gagnent en mettant le roi noir échec et mat.',
        'Les pions blancs se déplacent et se promeuvent comme aux échecs classiques ; le roi noir doit parer les échecs comme d’habitude. Sans roi, les Blancs ne peuvent pas être en échec : un pion bloqué ne bouge simplement pas.',
        'Pas de roque pour les Blancs (pas de roi) ; les Noirs roquent normalement. Côté nombre de pièces, la partie ne se termine jamais par « matériel insuffisant » : les pions restants peuvent toujours se promouvoir.',
        'Cette variante ne compte pas pour le classement Elo.'
      ]]
    ] },
    { id: 'racing', title: 'Sprint des rois (Racing Kings)', blocks: [
      ['ul', [
        'Les deux armées, sans pions, commencent sur les deux premières rangées, côte à côte : le roi noir en a2, le roi blanc en h2, les dames derrière eux aux coins.',
        'Les deux rois font la course vers la 8e rangée : le premier à y arriver gagne. Si le roi adverse peut y arriver dès le coup suivant, la partie est nulle.',
        'Il n’y a pas d’échec : les coups qui mettent le roi adverse en échec sont interdits (y compris arriver juste à côté de lui), le roi ne peut pas être capturé, et il n’y a ni mat ni pat — sans coup légal, la partie est nulle.',
        'Pas de roque, pas de pions donc pas de promotion. Toutes les autres pièces se déplacent comme aux échecs classiques.',
        'Cette variante ne compte pas pour le classement Elo.'
      ]]
    ] },
    { id: 'koth', title: 'Roi au centre (King of the Hill)', blocks: [
      ['ul', [
        'Placement et déplacements des échecs classiques (roque, prise en passant et promotion inclus).',
        'Le premier roi à atteindre une des quatre cases centrales (d4, d5, e4, e5) gagne immédiatement.',
        'L’échec et mat gagne aussi, comme aux échecs classiques. Il n’y a pas de nulle pour « matériel insuffisant » : un roi seul peut toujours marcher vers le centre.',
        'Cette variante ne compte pas pour le classement Elo.'
      ]]
    ] },
    { id: 'territory', title: 'Capture de territoire', blocks: [
      ['ul', [
        'Les déplacements sont ceux des échecs classiques (roque, prise en passant et promotion inclus), mais chaque case traversée par une pièce prend la couleur de son camp : une tour qui va de a1 à a8 peint toute la colonne a, y compris la case d’arrivée. Le cavalier, qui saute, ne peint que sa case d’arrivée. Au départ, les cases occupées appartiennent à leur camp ; les cases jamais visitées ne comptent pour personne.',
        'La partie s’arrête comme aux échecs classiques (échec et mat, pat, triple répétition, 50 coups), mais le vainqueur est alors celui qui possède le plus de cases à ce moment-là — même si c’est le roi qui vient d’être maté qui en a le plus. Égalité de cases : partie nulle.',
        'L’abandon et le temps écoulé donnent la victoire à l’adversaire, comme aux échecs classiques, sans compter les cases.',
        'Cette variante ne compte pas pour le classement Elo.'
      ]]
    ] },
    { id: 'yalta', title: 'Échecs à 3 (Yalta)', blocks: [
      ['ul', [
        'Trois joueurs, Blancs, Noirs et Rouges, sur un échiquier hexagonal de 96 cases ; chacun a 4 rangées de 8 colonnes et les pièces habituelles. On joue à tour de rôle dans l’ordre des couleurs.',
        'Le centre est formé de 6 cases qui se touchent par un seul coin : une diagonale qui traverse le centre peut continuer de deux façons.',
        'Pas de roque ni de prise en passant. Un pion est promu en atteignant la dernière rangée d’un autre camp.',
        'Un joueur sans coup légal à son tour est éliminé (qu’il soit mat ou pat) et ses pièces disparaissent.',
        'Un roi laissé en prise peut être capturé : son camp est alors éliminé.',
        'Le dernier joueur en jeu gagne. S’il ne reste que des rois, la partie est nulle.',
        'Pas de pendule, d’Elo ni d’enregistrement pour ces parties.'
      ]]
    ] },
    { id: 'cross4', title: 'Échecs à 4', blocks: [
      ['ul', [
        'Quatre joueurs, Rouges, Bleus, Jaunes et Verts, sur un échiquier en croix de 14 × 14 cases (coins de 3 × 3 retirés). On joue à tour de rôle dans cet ordre.',
        'Mêmes règles qu’à 3 : pas de roque ni de prise en passant, élimination du joueur sans coup légal (ses pièces disparaissent), roi en prise capturable, nulle s’il ne reste que des rois.',
        'Promotion sur la 8e rangée en comptant depuis son camp, soit au milieu de l’échiquier.',
        'Option équipes 2 contre 2 : les camps opposés sont alliés (Rouges + Jaunes contre Bleus + Verts) et ne peuvent pas prendre les pièces de leur allié. La première équipe qui perd un joueur a perdu.',
        'Sans équipes : chacun pour soi, le dernier en jeu gagne.',
        'Pas de pendule, d’Elo ni d’enregistrement pour ces parties.'
      ]]
    ] },
    { id: 'online', title: 'Parties en ligne', blocks: [
      ['ul', [
        'Le créateur reçoit un code de 5 caractères à donner à son adversaire. Les appareils sont reliés directement (pair-à-pair) : les coups et les messages ne passent par aucun serveur.',
        'Le créateur choisit sa couleur (Blancs, Noirs ou au hasard). Une partie complète refuse un nouveau joueur, qui peut la regarder en spectateur avec le même code.',
        'Hôte : l’appareil du créateur arbitre la partie (règles, pendule). S’il part, un autre participant prend le relais automatiquement et chacun garde sa place.',
        'Reprise : un joueur qui quitte peut revenir avec « Reprendre » sur l’écran « Partie en ligne ». La partie n’existe que tant qu’au moins un participant reste connecté.',
        'Nulle : une proposition à la fois, annulée dès qu’un coup est joué.',
        'Échecs à plusieurs en ligne : la partie commence quand tous les sièges sont pris. Un joueur déconnecté peut être retiré par les autres (il est éliminé), sinon la partie resterait bloquée à son tour.'
      ]]
    ] },
    { id: 'chat', title: 'Chat des parties en ligne', blocks: [
      ['p', 'Les messages sont visibles par tous les participants de la partie, joueurs et spectateurs : il n’y a pas de message privé. Ils passent de pair à pair, ne sont pas modérés et ne sont pas conservés après la partie (50 derniers messages, 200 caractères maximum chacun, 5 messages par 10 secondes par personne).'],
      ['h', 'Règles de conduite'],
      ['ul', [
        'Reste courtois : pas d’insultes, de moqueries, de propos haineux ni de harcèlement.',
        'Ne partage aucune information personnelle (adresse, téléphone, mots de passe…), ni la tienne ni celle des autres.',
        'Spectateurs : ne conseillez pas les joueurs pendant la partie ; les commentaires sont bienvenus une fois qu’elle est finie.',
        'Pas de spam ni de liens douteux.'
      ]],
      ['h', 'Te protéger'],
      ['ul', [
        'Masquer le chat : dans la fenêtre de chat, « Réglages » cache tous les messages sur cet appareil.',
        'Ignorer quelqu’un : touche son message, puis « Ignorer ». Ses messages ne s’affichent plus sur cet appareil (par nom).'
      ]]
    ] },
    { id: 'stats', title: 'Statistiques anonymes', blocks: [
      ['p', 'Pour améliorer l’appli et les parties en ligne, elle envoie de petits compteurs anonymes au serveur de l’appli. Cette option est activée par défaut.'],
      ['h', 'Ce qui est envoyé'],
      ['ul', [
        'Des événements : ouverture de l’appli, début et fin d’une partie (mode, variante, type de fin, sans les coups), problème ouvert ou résolu, connexion en ligne réussie ou en erreur (type d’erreur), message de chat envoyé (sans son contenu).',
        'Le type de navigateur et de système (par exemple « Chrome » et « Android »), le numéro de version de l’appli et si elle est installée sur l’écran d’accueil.'
      ]],
      ['h', 'Ce qui n’est jamais envoyé'],
      ['ul', [
        'Ni nom ou pseudo, ni message de chat, ni coup ni contenu de partie (les coups ne partent que dans les parties en direct si tu les as acceptées, voir la section suivante), ni code de partie, ni identifiant de ton appareil.',
        'Ton adresse IP n’est pas conservée dans les statistiques : le serveur ne s’en sert que pour limiter le nombre d’envois (conservée quelques minutes seulement).',
        'Les compteurs sont agrégés par jour : rien ne permet de te reconnaître d’une visite à l’autre.'
      ]],
      ['h', 'Les couper'],
      ['p', 'Décoche « Envoyer des statistiques anonymes » sous la liste de l’écran « Règles ». L’appli ne contacte alors plus le serveur de statistiques.']
    ] },
    { id: 'live', title: 'Parties en direct', blocks: [
      ['p', 'Si tu l’acceptes, l’administrateur de l’appli peut voir en direct tes parties en cours (locales, contre l’IA et en ligne) et tes courses de problèmes pour repérer les bugs et modérer. Le choix t’est demandé au premier lancement et reste modifiable à tout moment : décoche « Partager mes parties en direct » sous la liste de l’écran « Règles ». Sans réponse ou en cas de refus, rien n’est envoyé.'],
      ['h', 'Ce qui est envoyé'],
      ['ul', [
        'Les coups de la partie, le mode (local, IA, en ligne, à plusieurs), la variante, la pendule choisie et le résultat, avec un numéro de partie tiré au hasard.',
        'Les joueurs apparaissent seulement comme « Blancs » et « Noirs » (ou le nom du camp) : le numéro de partie n’est lié ni à ton appareil ni à un nom.',
        'Course de problèmes : seulement les réglages (catégories, difficultés, durée), l’avancement et les scores, avec les joueurs numérotés « Joueur 1, 2… ». Partagée seulement si tous les joueurs ont accepté.'
      ]],
      ['h', 'Ce qui n’est jamais envoyé'],
      ['ul', [
        'Ni nom ou pseudo, ni message du chat, ni code de salle, ni identifiant de ton appareil.',
        'Ton adresse IP n’est pas conservée : le serveur ne s’en sert que pour limiter le nombre d’envois (quelques minutes seulement).'
      ]],
      ['h', 'Qui le voit et combien de temps'],
      ['ul', [
        'Seul l’administrateur voit ces parties. Rien n’est gardé au-delà de 15 minutes sans nouveau coup, ni au-delà d’une heure après la fin de la partie.',
        'En ligne, la partie n’est partagée que si les deux joueurs ont accepté (chez les spectateurs, rien n’est envoyé). À plusieurs, tous les joueurs doivent avoir accepté.',
        'Si tu retires ton accord, les parties que tu avais partagées sont retirées du direct.'
      ]]
    ] },
    { id: 'elo', title: 'Classement Elo', blocks: [
      ['ul', [
        'Calculé sur chaque appareil, pour les noms de joueurs suivis. Note de départ 1200 (une autre note peut être déclarée à la première partie).',
        'Comptent : les parties locales et en ligne terminées entre deux noms différents (classiques et Fischer 960), et les parties classiques contre Hulotte (pour le joueur, contre la note du niveau choisi, sauf en mode imitation). Les échecs à plusieurs, le 960 et les nouvelles variantes contre l’IA, la Horde, le Sprint des rois, le Roi au centre et la Capture de territoire ne comptent jamais.',
        'Facteur K : 40 pour moins de 20 parties, 30 de 20 à 39, 20 ensuite. Battre un joueur mieux classé rapporte plus de points.'
      ]]
    ] },
    { id: 'ai', title: 'Parties contre Hulotte', blocks: [
      ['ul', [
        'Tu choisis ta couleur, le niveau visé (en Elo, approximatif) et une pendule éventuelle. Le niveau est modifiable en cours de partie.',
        'L’IA réfléchit 1 à 2 secondes par coup. Sous 1300 environ, elle joue volontairement des coups imparfaits pour rester battable.',
        'En classique, ces parties comptent pour ton classement Elo si tu as donné ton nom : tu joues contre la note du niveau choisi, Hulotte n’a pas de classement. En 960, Horde, Sprint des rois et Roi au centre, elles ne comptent pas.',
        'Mode « Imitation » (case à cocher sur l’écran de réglage) : à chaque coup, Hulotte tire dans 90 % des cas un coup pondéré par sa fréquence dans les parties jouées sur cet appareil (enregistrées ou simplement jouées : chaque partie y entre automatiquement), sinon (10 %, ou position inconnue de cette base) le coup du moteur. Ces parties ne comptent jamais pour l’Elo.',
        'L’analyse des parties enregistrées (meilleur coup, imprécision, erreur, gaffe, précision) est une indication, pas une règle.'
      ]]
    ] },
    { id: 'puzzles', title: 'Problèmes', blocks: [
      ['ul', [
        'Trouve la suite de coups demandée (souvent un mat en quelques coups) ; le premier mauvais coup est signalé. Les problèmes résolus sont retenus sur l’appareil.',
        'Un problème peut avoir plusieurs branches : à ton tour, chaque branche prévue est une bonne réponse ; au tour de l’adversaire, l’appli joue une de ses défenses prévues, au hasard. Toutes les suites s’affichent une fois le problème résolu.',
        'Chacun peut proposer, modifier ou demander la suppression d’un problème. La position et la solution sont revérifiées automatiquement, puis validées à la main avant publication pour tous.',
        'Pas de contenu offensant dans le titre ou la description ; la solution doit être unique et correcte ; cite l’auteur ou la source si le problème vient d’ailleurs.'
      ]]
    ] },
    { id: 'race', title: 'Course de problèmes', blocks: [
      ['ul', [
        'Course privée en ligne : le créateur choisit les catégories et les difficultés (plusieurs possibles pour chacune, aucune = toutes) et la durée, puis donne le code de 5 caractères aux autres joueurs (12 au plus).',
        'Les problèmes viennent de la liste publique ; l’administrateur peut en retirer certains des courses.',
        'Tout le monde reçoit la même suite de problèmes, mélangée à chaque manche. Le créateur lance la course quand tout le monde est là ; après un compte à rebours de 3 secondes, chacun avance à son rythme.',
        'Un problème résolu rapporte 1 point. Un mauvais coup, ou « Passer », fait perdre le problème et passe au suivant. Au dernier coup d’un problème, tout coup qui fait mat est accepté.',
        'Classement : le plus de points ; à égalité, celui qui a atteint ce score le premier, puis le moins de problèmes ratés.',
        'La course s’arrête à la fin du temps (ou quand tous les joueurs ont fait tous les problèmes). Le créateur peut changer les réglages et lancer une nouvelle manche. S’il est parti, n’importe quel joueur peut le faire.',
        'Comme pour les parties en ligne, les appareils sont reliés directement et un autre participant prend le relais si l’hôte part. Une course ne compte pas pour le classement Elo.',
        'Si tous les joueurs ont accepté le partage en direct, l’administrateur voit l’avancement et le résultat de la course, sans aucun nom (voir « Parties en direct »).'
      ]]
    ] }
  ];

  function byId(id) {
    for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].id === id) return SECTIONS[i];
    return null;
  }

  function body(sec) {
    var box = U.el('div', 'rules-body');
    sec.blocks.forEach(function (b) {
      if (b[0] === 'h') box.appendChild(U.el('h4', null, b[1]));
      else if (b[0] === 'p') box.appendChild(U.el('p', null, b[1]));
      else if (b[0] === 'ul') {
        var ul = U.el('ul');
        b[1].forEach(function (t) { ul.appendChild(U.el('li', null, t)); });
        box.appendChild(ul);
      } else if (b[0] === 'table') {
        var dl = U.el('dl');
        b[1].forEach(function (r) { dl.appendChild(U.el('dt', null, r[0])); dl.appendChild(U.el('dd', null, r[1])); });
        box.appendChild(dl);
      }
    });
    return box;
  }

  // Écran « Règles » : un bouton par section, qui déplie son texte (une seule section ouverte à la fois)
  R.mount = function (host, openId) {
    U.clear(host);
    var openBody = null, openHead = null;
    SECTIONS.forEach(function (sec) {
      var head = U.button(sec.title, 'btn rules-head');
      var wrap = U.el('div', 'rules-sec');
      wrap.appendChild(head);
      function toggle(show) {
        if (openBody) { openBody.parentNode.removeChild(openBody); U.removeClass(openHead, 'open'); }
        var same = openHead === head;
        openBody = null; openHead = null;
        if (show === false || same) return;
        openBody = body(sec);
        wrap.appendChild(openBody);
        U.addClass(head, 'open');
        openHead = head;
        if (head.scrollIntoView) head.scrollIntoView();
      }
      U.on(head, 'click', function () { toggle(); });
      host.appendChild(wrap);
      if (sec.id === openId) toggle(true);
    });
    var opt = U.checkbox('Envoyer des statistiques anonymes', Stats.enabled(), function (on) { Stats.setEnabled(on); });
    U.addClass(opt, 'rules-stats');
    host.appendChild(opt);
    var liveOpt = U.checkbox('Partager mes parties en direct avec l’administrateur (sans noms)', Live.enabled(), function (on) { Live.setEnabled(on); });
    U.addClass(liveOpt, 'rules-stats');
    host.appendChild(liveOpt);

    // Sauvegarde complète de l'appareil (fichier JSON : parties, Elo, aide-mémoire, réglages…)
    var saveBox = U.el('div');
    saveBox.appendChild(U.el('h3', null, 'Sauvegarde complète'));
    saveBox.appendChild(U.el('p', 'hint', 'Exporte tes parties enregistrées, ton classement Elo, tes enchaînements d’aide-mémoire, tes problèmes résolus et tes réglages dans un fichier à garder ailleurs. L’import remplace les données actuelles de cet appareil (les parties en ligne en cours ne sont pas sauvegardées).'));
    var saveRow = U.el('div', 'btnrow');
    var expBtn = U.button('Exporter ma sauvegarde', 'btn primary', function () {
      var text = JSON.stringify(window.SaveData.buildSave(collectSaveEntries(), null), null, 2);
      var ta = U.el('textarea', 'txt pgn');
      ta.value = text; ta.readOnly = true; ta.rows = 10;
      U.dialog({
        title: 'Sauvegarde complète',
        text: 'Télécharge le fichier ou copie le texte pour le garder ailleurs (autre appareil, ordinateur…).',
        node: ta,
        buttons: [
          { label: 'Télécharger', keep: true, fn: function () { if (!downloadSave(text)) U.toast('Téléchargement impossible ici : copie le texte'); } },
          { label: 'Copier', keep: true, fn: function () { U.copy(text, function (ok) { U.toast(ok ? 'Copié' : 'Copie impossible : sélectionne le texte'); }); } },
          { label: 'Fermer', primary: true }
        ]
      });
    });
    var fileIn = document.createElement('input');
    fileIn.type = 'file'; fileIn.setAttribute('accept', 'application/json,.json'); fileIn.style.display = 'none';
    var impBtn = U.button('Importer une sauvegarde', 'btn', function () { fileIn.click(); });
    saveRow.appendChild(expBtn); saveRow.appendChild(impBtn);
    saveBox.appendChild(saveRow);
    var saveErr = U.el('div', 'error');
    saveBox.appendChild(saveErr);
    saveBox.appendChild(fileIn);
    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f || !window.FileReader) return;
      var rd = new FileReader();
      rd.onload = function () {
        var parsed = window.SaveData.parseSave(String(rd.result || ''));
        if (parsed.error) { saveErr.textContent = parsed.error; return; }
        var keys = Object.keys(parsed.data);
        U.dialog({
          title: 'Importer la sauvegarde',
          text: 'Importer ce fichier (' + keys.length + ' élément(s)) remplacera les parties, le classement et les réglages actuels de cet appareil.',
          buttons: [
            { label: 'Annuler' },
            { label: 'Importer', danger: true, fn: function () {
              keys.forEach(function (k) { try { window.localStorage.setItem('chess.' + k, JSON.stringify(parsed.data[k])); } catch (e) { /* ignore */ } });
              U.toast('Sauvegarde importée : rechargement…');
              setTimeout(function () { window.location.reload(); }, 400);
            } }
          ]
        });
      };
      rd.readAsText(f);
    });
    host.appendChild(saveBox);
  };

  function collectSaveEntries() {
    var entries = {}, i, k;
    try {
      for (i = 0; i < window.localStorage.length; i++) {
        k = window.localStorage.key(i);
        if (!k || k.indexOf('chess.') !== 0) continue;
        var raw = window.localStorage.getItem(k), val;
        try { val = JSON.parse(raw); } catch (e) { val = raw; }
        entries[k.slice(6)] = val;
      }
    } catch (e) { /* stockage indisponible */ }
    return entries;
  }

  function downloadSave(text) {
    try {
      var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = U.el('a');
      a.href = url;
      a.download = 'echecs-sauvegarde-' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      return true;
    } catch (e) { return false; }
  }

  R.dialog = function (id, buttons) {
    var sec = byId(id) || SECTIONS[0];
    var node = U.el('div', 'rules-dlg');
    node.appendChild(body(sec));
    U.dialog({ title: sec.title, node: node, buttons: buttons || [{ label: 'Fermer', primary: true }] });
  };

  // Section à ouvrir depuis le menu d'une partie
  R.sectionFor = function (ctrl) {
    var g = ctrl && ctrl.game;
    if (g && g.variant) return g.variant;   // 'yalta' / 'cross4' (à plusieurs) ou 'horde' / 'racing' / 'koth'
    if (g && g.startFen && g.startFen !== Chess.START) return '960';
    return 'classic';
  };

  R.sections = SECTIONS;
})();
