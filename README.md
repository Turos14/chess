# Échecs — pendule, parties locales et en ligne

Application web en JS / CSS / HTML (sans framework, code ES5 pour les anciens iOS / Android).

## Fonctions

- **Pendule seule** : deux moitiés d'écran face à face (celle du haut est retournée), bandeau central
  de la couleur du joueur dont c'est le tour, avec 3 boutons ronds (pause, plein écran, quitter).
  Les Blancs touchent leur moitié pour lancer la pendule, puis chaque joueur touche la sienne à la fin de son tour.
  Réglages : temps (et incrément) par joueur, alertes silencieux / vibreur / son. Quitter demande confirmation.
- **Partie d'échecs locale** (2 joueurs, sans IA) : règles complètes (roque, prise en passant, promotion, mat, pat,
  nulle par répétition / 50 coups / matériel insuffisant), pendule optionnelle, vue inversée / alternée,
  mode « face à face » (pièces du joueur du haut retournées), abandon, nulle.
- **Partie en ligne** (pair-à-pair, comme l'app poker) : créer une partie (code à 5 caractères) ou la rejoindre avec un
  nom d'utilisateur, mode **spectateur** avec le même code, abandon / nulle, pendule. **Si l'hôte se déconnecte, un autre
  participant prend automatiquement le relais** (les joueurs passent avant les spectateurs), la pendule est figée pendant
  la bascule, et chacun retrouve son siège. Un joueur qui revient (« Reprendre ») retrouve sa place.
  **Chat écrit** (bouton « Chat », compteur de messages non lus) entre joueurs et spectateurs, aussi dans les échecs à
  plusieurs en ligne ; règles de conduite à la première ouverture, chat masquable et participants ignorables (sur l'appareil).
- **Statistiques anonymes** (activées par défaut, désactivables sous la liste de l'écran « Règles ») : compteurs d'usage
  envoyés par lots au relais (ouvertures, parties, problèmes, erreurs de connexion en ligne, navigateur / système, version) ;
  jamais de nom, de message, de coup ni d'identifiant d'appareil. Rien n'est envoyé en développement local.
- **Parties en direct** (consentement demandé au premier lancement, modifiable sous la liste de l'écran « Règles ») : si tu acceptes,
  l'administrateur voit en direct les coups de tes parties en cours (locales, IA, en ligne, à plusieurs) et l'avancement / le
  résultat des courses de problèmes (scores de « Joueur 1, 2… »), **sans aucun nom ni pseudo**, supprimés 15 min après la
  dernière activité (1 h après la fin). En ligne, partagée seulement si tous les joueurs ont accepté.
- **Règles** : écran « Règles » depuis l'accueil, et « Règles » dans le menu d'une partie (ouvre la variante jouée).
- **Partie contre Hulotte** (la chouette, jouée par Stockfish calibré approximativement sur l'Elo visé) : choisis ta couleur, le niveau
  de l'IA (pré-rempli avec ton Elo actuel si ton nom est suivi), avec ou sans pendule. En **classique**
  uniquement, la partie compte pour ton classement Elo (contre la note du niveau choisi, si tu as donné ton
    nom) ; en 960 et dans les autres variantes, elle ne compte pas. Le niveau est modifiable **en cours de
  partie** (menu « Niveau de l'IA », s'applique au coup suivant). Case **« Imitation »** : à chaque coup,
  Hulotte tire dans 90 % des cas un coup pondéré par sa fréquence dans les parties jouées sur cet appareil
  (enregistrées ou simplement jouées — chaque partie alimente automatiquement la base, par position et par
  variante ; repli moteur si la position est inconnue, et 10 % de coups moteur)
  — ces parties ne comptent pas pour l'Elo.
- **Classement Elo** (onglet dédié) : chaque partie locale ou en ligne terminée entre deux joueurs nommés
  différemment (pas juste « Blancs »/« Noirs ») met à jour leur note (1200 au départ, K décroissant avec
  l'expérience). Case à cocher pour désactiver au cas par cas. **Classement propre à l'appareil** (stocké dans le
  navigateur, comme l'historique des parties) : en ligne, chaque participant calcule sa propre copie à partir du
  même résultat, ce n'est pas un classement central partagé. Touche un joueur pour voir sa **courbe** de progression
  (survol/glisser pour le détail de chaque partie). Le bouton **« Calculer une partie »** permet d'enregistrer un
  résultat obtenu ailleurs (échiquier physique, autre appli) : deux noms, qui a gagné (ou nulle), et les nouvelles
  notes s'affichent — c'est un raccourci vers le même calcul, sans passer par une partie jouée dans l'app.
  Quand un nom est nouveau, un champ facultatif **« Elo de départ »** apparaît (partie locale, en ligne, calcul
  manuel) pour partir d'une note connue plutôt que de 1200 ; il est ignoré si ce joueur existe déjà.
- **Enregistrement et revue** : proposition d'enregistrer en fin de partie ; bouton « Enreg. » pour enregistrer
  le plateau actuel + les coups suivants jusqu'à l'arrêt. Revue pas à pas / lecture auto, export PGN (ligne
  principale). Les parties sont stockées dans le navigateur (`localStorage`).
- **Analyse commentée par Hulotte** (la chouette) : dans la revue d'une partie enregistrée, « Analyser avec Hulotte »
  fait évaluer chaque position par Stockfish à pleine force (~0,35 s par position, sur l'appareil). Chaque coup est
  classé (★ meilleur coup, ?! imprécision, ? erreur ou mat manqué, ?? gaffe, d'après la perte de chances de gain,
  échelle Lichess), commenté par Hulotte à partir des variantes du moteur (ce que fait le coup, la réponse adverse et ce
  qu'elle coûte — pièce perdue, mat —, le coup qu'il fallait jouer et ce qu'il gagnait, l'évaluation avant/après), et la position de départ affiche le bilan
  (précision par joueur, nombre d'erreurs). Courbe d'évaluation cliquable, boutons « Moment clé » pour sauter aux
  erreurs. Résultat gardé dans la partie enregistrée ; analyse interrompue reprenable. Ligne principale seulement.
- **Branches dans les parties enregistrées** : depuis la revue, « + Nouvelle branche depuis ce coup » pour jouer
  une variante à partir d'une position de la ligne principale (coups manuels sur l'échiquier) ; « Continuer cette
  branche » pour reprendre l'édition d'une branche existante. Choix **« L'IA joue : Personne / Blancs / Noirs /
  Les deux »** : l'IA prend 0, 1 ou 2 camps, chacun à **sa propre note Elo suivie** (celle du nom sous ce camp dans le
  classement, sinon 1200) ; avec un seul camp, on joue l'autre à la main et « Annuler le coup » retire aussi la
  réponse de l'IA. Modifiable à tout moment de l'édition. Restriction volontaire : pas de
  branche depuis une autre branche (pas de sous-arbre).
- **Échecs aléatoires Fischer (960)** : choix « 960 » dans les réglages des parties locale, en ligne et contre
  l'IA. Les pièces de la 1re rangée sont tirées au hasard parmi les 960 placements possibles (fous de couleurs
  opposées, roi entre les deux tours), **indépendamment pour chaque camp** : Blancs et Noirs n'ont en général pas
  le même placement. **Pas de roque** dans ces parties (choix de l'appli). Fonctionne aussi en ligne (position
  transmise par l'hôte, conservée en cas de bascule), dans les
  parties enregistrées et l'export PGN (position de départ dans la balise `FEN`). Option « 960+ » : le 960
  officiel, même placement pour les deux camps et roque autorisé.
- **Horde, Sprint des rois et Roi au centre** : variantes à victoire spéciale (règles façon Lichess), choisies
  dans les réglages des parties locale, en ligne et contre l'IA (le moteur les joue nativement via
  `UCI_Variant`). *Horde* : 36 pions blancs sans roi contre l'armée noire complète (les Noirs gagnent en
  capturant tous les pions, les Blancs par mat). *Sprint des rois (Racing Kings)* : les deux armées sans pions
  sur les rangs 1-2 côte à côte, premier roi en 8e rangée gagne, coups donnant échec interdits. *Roi au centre (King of the
  Hill)* : premier roi en d4/d5/e4/e5 gagne, le mat aussi. Ces trois variantes ne comptent pas pour l'Elo
  (en classique contre l'IA, en revanche, la partie compte — voir ci-dessus).
- **Capture de territoire** : les cases traversées par une pièce prennent la couleur de son camp (une tour de a1
  à a8 peint toute la colonne) ; au mat, au pat, à la répétition ou aux 50 coups, le joueur avec le plus de cases
  gagne. Même disponibilité que les autres variantes, hors Elo.
- **Problème du jour, série quotidienne et Puzzle Rush** (onglet Problèmes) : un problème fixe par jour (le même
  pour tous les appareils), série de jours consécutifs résolus stockée sur l'appareil ; Puzzle Rush solo :
  3 minutes, 3 erreurs, record personnel local.
- **Revanches** : en fin de partie locale ou contre l'IA, « Revanche » (mêmes couleurs) ou « couleurs inversées » ;
  en ligne, proposition de revanche avec échange des camps (l'adversaire accepte ou refuse).
- **Indice en partie** : bouton dans la barre d'outils des parties locale et contre l'IA (jamais en ligne) :
  le moteur surligne la pièce à jouer et annonce le coup ; la partie devient « aidée » et ne compte plus pour l'Elo.
- **Thèmes d'échiquier** : Bois, Bleu, Vert ou Gris (Menu de partie → Réglages), appliqués partout.
- **Sauvegarde complète** : écran Règles, export/import d'un fichier JSON (parties enregistrées, Elo,
  aide-mémoire, problèmes résolus, réglages) ; les parties en ligne en cours et l'identifiant d'appareil ne sont
  pas sauvegardés. En tête de la liste des parties enregistrées, résumé des résultats par variante.
- **Échecs à plusieurs** (onglet dédié) : **3 joueurs** sur l'échiquier hexagonal « Yalta » (96 cases, Blancs /
  Noirs / Rouges) ou **4 joueurs** sur l'échiquier en croix 14×14 (Rouges / Bleus / Jaunes / Verts, option équipes 2
  contre 2). Sur un seul appareil, ou **en ligne** (chacun sur son appareil, code à 5 caractères, spectateurs ; même
  réseau pair-à-pair et même bascule d'hôte que la partie en ligne à deux ; la partie commence quand tous les sièges
  sont pris, un joueur déconnecté peut être retiré par les autres). Échiquier en SVG qui peut tourner vers le joueur
  au trait (en ligne : vers son propre camp), revue des coups ‹ ›, abandon d'un joueur.
  Règles simplifiées (v1) : pas de roque ni de prise en passant ; promotion sur la dernière rangée d'un autre camp
  (3 joueurs) ou la 8e rangée (4 joueurs) ; un joueur sans coup légal est éliminé (mat ou pat) et ses pièces
  disparaissent ; un roi laissé en prise peut être capturé ; le dernier en jeu gagne. Pas de pendule, d'Elo ni
  d'enregistrement pour ces parties.
- **Pièces qui glissent** de leur case de départ à leur case d'arrivée à chaque coup (parties, revue, problèmes,
  échecs à plusieurs).
- **Revoir les coups précédents en cours de partie** : boutons ‹ › dans la barre d'outils ; l'échiquier montre
  l'ancienne position sans pouvoir jouer (la partie et la pendule continuent), toucher l'échiquier ou › jusqu'au bout
  revient à la position actuelle.
- **Score matériel** affiché dans le bandeau du joueur en avance (ex. « +3 »), recalculé à chaque coup.
- **Problèmes** (onglet dédié) : liste **publique, partagée entre tous les visiteurs** (contrairement au reste de
  l'appli, qui est propre à chaque appareil). Résolution sur l'échiquier, indice, « Voir la solution », suivi
  « résolu » local (coche ✓). Bouton **« Proposer un problème »** : un **éditeur visuel** en deux étapes — 1) place
  les pièces sur l'échiquier (palette, position de départ ou échiquier vide, trait à qui), 2) joue directement sur
  l'échiquier le ou les coups de la solution (un seul pour un mat en 1, plusieurs en alternant avec les réponses de
  l'adversaire pour une combinaison plus longue), avec **branches et sous-branches** possibles : revenir à un coup et en
  jouer un autre crée une branche — au trait du joueur ce sont d'autres bonnes réponses, au trait de l'adversaire
  d'autres défenses (l'appli en joue une au hasard). Format texte façon PGN : `d1h5 g7g6 (g8f6 h5f7) h5f7` ; dans
  `puzzles.json`, `solution` garde la ligne principale et `variations` l'arbre complet — puis **« Envoyer »** transmet la proposition au relais, sans
  aucun compte (un lien permet aussi de saisir directement une FEN/solution en texte). Elle est **validée par la
  modération dans l'appli admin**, puis une Action GitHub la revérifie avec le même moteur d'échecs que le site et
  l'ajoute automatiquement à la liste publique. Voir « Comment marche l'ajout de problèmes » ci-dessous. Bouton
  **« Suppr. »** sur chaque problème : envoie de la même façon une demande de suppression, traitée seulement après
  validation dans l'admin (voir « Comment marche la suppression de problèmes »). **Catégorie** et **niveau de difficulté** (optionnels, choisis par le créateur à la
  proposition) : la liste publique affiche un onglet par catégorie utilisée (créé automatiquement, aucune liste
  figée à l'avance) et un filtre par niveau (Facile / Moyen / Difficile), pour que chaque joueur choisisse ce qu'il
  veut résoudre. Un problème peut avoir **plusieurs catégories** (à la proposition : touche une ou plusieurs catégories
  existantes, et/ou écris-en de nouvelles séparées par des virgules ; liste dans `puzzles.json`) : il apparaît alors dans chaque onglet. Un champ **Rechercher** filtre la liste par titre,
  auteur, catégorie, niveau ou description (sans tenir compte des majuscules ni des accents). Le créateur peut
  ajouter une **description** (texte libre, 1000 caractères max.) affichée sous le problème. Bouton **« Modif. »**
  sur chaque problème : rouvre l'éditeur avec sa position et sa solution, puis envoie une demande de modification —
  appliquée seulement après validation dans l'admin (voir « Comment marche la modification de
  problèmes »).
- **Course de problèmes** (bouton dans l'onglet « Problèmes ») : course **privée en ligne** entre amis (pair-à-pair, code
  de 5 caractères, 12 joueurs max., spectateurs possibles). Le créateur choisit **une ou plusieurs catégories** et **une ou
  plusieurs difficultés** (aucune = toutes) parmi les problèmes publics, et la durée (1, 2, 3 ou 5 min) ; il lance la
  course quand tout le monde est là. Même suite de problèmes pour tous (mélangée à chaque manche), compte à rebours de
  3 s, puis chacun avance à son rythme : 1 point par problème résolu, un mauvais coup ou « Passer » fait perdre le
  problème. Classement en direct, résultats à la fin, « Nouvelle manche » et « Réglages » pour le créateur (ou n'importe
  quel joueur s'il est parti). Bascule d'hôte et reprise comme pour les parties en ligne.
- **Aide-mémoire** (onglet dédié) : enchaînements de coups à retenir (ouvertures, pièges, finales…), joués sur
  l'échiquier depuis la position initiale ou une position placée à la main (éditeur de plateau proposé à la création,
  modifiable ensuite), avec un titre et des notes. Navigation coup par coup ; rejouer un autre coup au
  milieu de la ligne remplace la suite (après confirmation). Enregistrement automatique, recherche par titre, notes ou
  coups. **S'entraîner** : on choisit son camp (Blancs, Noirs ou les deux) et on rejoue la ligne de mémoire (coups
  et notes masqués), l'adversaire répond seul ; un coup faux compte une erreur, avec « Indice » (pièce à jouer
  surlignée) et « Voir le coup ». **Propre à l'appareil** (`localStorage`) : rien n'est envoyé ni partagé.
- **Plein écran** pour les parties en cours et la pendule (API Fullscreen ; sur iPhone : « Sur l'écran d'accueil »).
- **Transitions** : fondu à la navigation entre écrans, fondu + léger zoom pour les boîtes de dialogue, fondu +
  glissé pour les notifications. Implémentation robuste aux clics rapprochés (jamais deux écrans visibles à la
  fois, jamais un écran bloqué à mi-fondu — voir `App.show` dans `app.js`).

## Lancer / tester

```bash
npm start            # serveur de fichiers local : http://localhost:3000
npm test             # moteur (perft) + logique de salle (sièges, pendule, bascule d'hôte)
```

## Héberger

L'app est **100 % statique** : copier le dossier `public/` sur n'importe quel hébergement de fichiers (nginx, Web Station…),
**aucun serveur Node** n'est nécessaire. Servir en **HTTPS** (verrou d'écran, presse-papiers, WebRTC sur certains navigateurs).

Aussi hébergée automatiquement par **GitHub Pages** via `.github/workflows/deploy.yml` (publie `public/` à chaque
push sur `main`) : **https://turos14.github.io/chess/**. Une deuxième copie, indépendante du NAS.

## Mises à jour et cache

Le serveur ne renvoie **aucun en-tête `Cache-Control`** pour les fichiers statiques (vérifié en production) : les
navigateurs appliquent alors leur propre heuristique, et une appli **ajoutée à l'écran d'accueil iOS** en particulier
peut rester bloquée longtemps sur une version JS/CSS ancienne sans jamais revérifier le serveur — au point qu'une
fonctionnalité entière (comme le classement Elo) peut sembler ne pas marcher alors que le code est à jour côté serveur.

- **Palliatif déjà en place dans le code** : chaque référence à un fichier de `public/` porte `?v=N`
  (voir le commentaire en tête de `public/index.html`). Après un déploiement qui touche `public/js` ou `public/css`,
  incrémenter ce `N` (dans `index.html` et dans `public/js/net.js` pour `peerjs.min.js`) force les navigateurs à
  aller chercher une version « différente », sans dépendre des en-têtes du serveur. Ça ne couvre que les fichiers
  *chargés depuis* `index.html` — si `index.html` lui-même reste en cache (typiquement l'icône iOS), rien ne le
  détecte automatiquement.
- **Vrai correctif, côté serveur (recommandé)** : faire renvoyer par nginx `Cache-Control: no-cache` sur ce dossier,
  pour forcer une revalidation (rapide, via `ETag`) à chaque visite :
  ```nginx
  location /apps/chess/ {
      add_header Cache-Control "no-cache";
  }
  ```
- **Si un appareil reste bloqué sur une ancienne version** : sur iPhone/iPad, supprimer puis réajouter l'icône
  à l'écran d'accueil (ou forcer-quitter l'appli depuis le multitâche avant de la rouvrir) ; dans un navigateur,
  un rechargement forcé (vider le cache du site) suffit.
- Par ailleurs, si le Classement Elo reste ouvert dans un onglet pendant qu'une partie se termine dans un **autre**
  onglet du même navigateur, l'écran se met maintenant à jour tout seul (écoute de l'évènement `storage`).

## Comment marche l'IA

- Moteur : **Stockfish.js 10** (vendor/, GPL-3.0, voir `stockfish-README.txt`), ~430 Ko, chargé en **Web Worker**
  (protocole UCI par `postMessage`). Choisi pour sa légèreté : les versions récentes de Stockfish nécessitent un
  réseau de neurones (NNUE) de plusieurs dizaines de Mo, disproportionné pour une appli statique. Temps de
  réflexion tiré au hasard entre 1 et 2 s à chaque coup, quel que soit le niveau.
- Cette version n'a **pas** les options `UCI_LimitStrength`/`UCI_Elo` des Stockfish récents. La difficulté est donc
  calibrée nous-mêmes (`public/js/engineStrength.js`, testable sous Node) à partir du réglage « Skill Level »
  (0-20) + le temps de réflexion, et étendue en dessous de ~1300 en piochant au hasard parmi plusieurs des
  meilleurs coups (Skill Level seul ne descend pas assez bas pour un vrai débutant). Approximatif par nature, et
  calé sur l'Elo **local** de l'app (voir ci-dessus), pas sur un classement FIDE.
- Fischer 960 : les parties de l'appli sont sans roque, donc en FEN classique pour le moteur. Pour une FEN avec
  roques 960 (droits notés par colonne de tour, ex. `HAha`), l'option `UCI_Chess960` du moteur est activée
  automatiquement et il annonce ses roques « roi sur tour » (`b1h1`), ce que `chess.js` accepte.
- `public/js/engine.js` encapsule le Worker ; `public/js/ai.js` est le mode de jeu (comme `local.js`/`online.js`).

## Comment marche le mode en ligne

- Transport : **WebRTC** (canaux de données directs entre appareils) via **PeerJS** (`public/vendor/peerjs.min.js`).
  Le serveur public gratuit de PeerJS (`0.peerjs.com`) sert uniquement à mettre les appareils en relation ;
  STUN / TURN publics pour traverser les box et pare-feux. Les coups ne passent pas par lui.
- Le créateur **héberge** : son appareil arbitre la partie (règles, pendule) et diffuse l'état à tous.
  L'identifiant de la salle est `echecs-v1-<CODE>`.
- **Bascule d'hôte** : si l'hôte disparaît (fermeture, coupure, veille), chaque appareil retente d'enregistrer cet
  identifiant avec un délai aléatoire croissant ; le premier devient hôte et repart du dernier état reçu, les autres se
  reconnectent à lui. Les sièges sont liés à un identifiant client mémorisé sur l'appareil (pas à la connexion).
- **Chat** : les messages passent par les mêmes canaux pair-à-pair. L'hôte les nettoie (200 caractères max, 5 messages
  / 10 s par participant), garde les 50 derniers dans l'état diffusé (ils survivent donc à une bascule d'hôte) et
  n'envoie jamais l'identifiant client de l'auteur, seulement « c'est moi » à chacun (`chat.js`, `chatview.js`).
- Limites : la partie n'existe que tant qu'au moins un participant est connecté ; les appareils doivent gérer WebRTC
  (iOS 11+, Android 5+). Sans accès au serveur PeerJS, le mode en ligne échoue, le reste de l'app fonctionne.
- Serveur PeerJS personnel (facultatif) : définir `window.PEER_CONFIG = { host: '…', port: 443, path: '/', secure: true }`
  avant les scripts (ex. `<script>` dans `index.html`), ou tester avec `?peer=hote:9000` dans l'URL.

## Comment marche l'ajout de problèmes

L'appli reste 100 % statique côté client ; le seul service est le relais (`relais/`, Vercel). **Toute demande
(ajout, modification, suppression) passe par la modération de l'appli admin** avant d'être publiée par le bot.
Le flux :

1. Dans l'appli, **« Proposer un problème »** ouvre un éditeur en deux étapes : placement des pièces
   (`public/js/puzzles.js`, échiquier interactif + palette de pièces), puis les coups de la solution joués
   directement dessus (autant que voulu). Le texte libre (FEN + coups UCI) reste possible en secours. Validation
   locale (même moteur `chess.js`), puis **« Envoyer »** : le relais crée un ticket étiqueté `puzzle-pending`
   (même format que `.github/ISSUE_TEMPLATE/puzzle.yml` ; un ticket ouvert directement sur GitHub avec ce
   formulaire reçoit la même étiquette et suit le même chemin). Aucun compte n'est demandé.
2. La demande apparaît dans la file de l'**appli admin** (`relais/admin/`), avec l'échiquier et la solution
   rejouable. « Approuver » poste un commentaire d'approbation (marqueur caché `<!-- admin-approve:propose -->`, accepté seulement de Turos14) ; « Refuser » commente et ferme le ticket.
3. L'approbation (ce commentaire, ou l'étiquette `puzzle-approved` posée à la main) lance `.github/workflows/puzzle-intake.yml`, qui exécute
   `scripts/puzzle-intake.js` (Node) : relit le corps du ticket, **revalide** la FEN et chaque coup de la
   solution avec `public/js/chess.js` (ne fait jamais confiance au client).
4. Si c'est valide : ajoute/maj le problème dans `public/data/puzzles.json` (id préfixé `gh-<numéro de ticket>`,
   pour ne jamais entrer en collision avec les problèmes de départ, en `seed-N`), commit + push sur `main`, commente
   et ferme le ticket. Un push fait avec le jeton par défaut de l'Action ne redéclenche pas les autres workflows sur
   push (anti-boucle, limitation volontaire de GitHub) : le déploiement Pages est donc **déclenché explicitement**
   (`gh workflow run deploy.yml`) après ce push. Si la FEN/solution est invalide : commente l'erreur précise et
   laisse le ticket ouvert (retirer puis remettre `puzzle-approved` relance la vérification). La **catégorie** (texte libre) et le **niveau de
   difficulté** (liste déroulante Facile/Moyen/Difficile) du ticket sont repris tels quels, les deux étant optionnels
   (un niveau qui ne correspondrait à aucune des trois valeurs attendues — ticket modifié à la main par exemple —
   est rejeté comme une FEN invalide).
5. Visible par tout le monde dans l'onglet **Problèmes** à la republication (~1 min), la liste étant rechargée à
   chaque ouverture de l'écran (anti-cache par horodatage, pas seulement `?v=N` : la liste change sans déploiement).

Le suivi « résolu » (✓) est **local à l'appareil** (`localStorage`), comme le reste de
l'appli — ce n'est que la liste des problèmes elle-même qui est partagée.

## Comment marche la suppression de problèmes

Contrairement à l'ajout, rien dans le contenu d'une demande de suppression ne peut être validé automatiquement
(pas de FEN/solution à vérifier) : le contrôle se fait donc par **validation manuelle**, via une 2ᵉ étiquette que
seule la modération peut poser (depuis l'appli admin).

1. Chaque problème de la liste publique a un bouton **« Suppr. »** qui envoie au relais une demande de suppression
   (ticket au format de `.github/ISSUE_TEMPLATE/delete-puzzle.yml`, étiquette `delete-puzzle`) avec son identifiant. On peut aussi y indiquer plusieurs identifiants à
   la fois (séparés par des espaces).
2. Ce ticket **ne déclenche rien tout seul**. `.github/workflows/puzzle-delete.yml` ne lance
   `scripts/puzzle-delete.js` que si le ticket porte **à la fois** `delete-puzzle` **et** `delete-approved` — la
   « Approuver » dans l'appli admin poste à la place un commentaire d'approbation, qui déclenche aussi l'Action
   (événement `labeled`).
3. Une fois approuvé : retire le(s) identifiant(s) demandé(s) de `public/data/puzzles.json`, commit + push sur
   `main` (et déclenche le déploiement Pages, comme pour l'ajout), commente le résultat (supprimés / introuvables)
   et ferme le ticket.

## Comment marche la modification de problèmes

Même principe que la suppression : n'importe qui peut demander, la modération valide dans l'appli admin.

1. Le bouton **« Modif. »** d'un problème rouvre l'éditeur visuel directement sur ses coups de solution (« ‹ Échiquier »
   pour changer la position), puis le formulaire pré-rempli avec son titre, ses catégories, son niveau et sa
   description. « Envoyer » crée par le relais un ticket `edit-puzzle` (`.github/ISSUE_TEMPLATE/edit-puzzle.yml`)
   qui décrit le problème **tel qu'il doit devenir** : un champ optionnel vidé est effacé.
2. Ce ticket **ne déclenche rien tout seul**. `.github/workflows/puzzle-edit.yml` ne lance `scripts/puzzle-edit.js`
   qu'au moment de l'approbation (commentaire « Approuver » de l'admin, ou étiquette `edit-approved` posée à la main) (évènement `labeled` uniquement : modifier le
   ticket après approbation ne relance rien, il faut retirer puis remettre l'étiquette).
3. Le script revérifie FEN et solution avec `public/js/chess.js`, remplace le problème dans
   `public/data/puzzles.json` (l'id, l'auteur et la date d'ajout sont conservés, `editedAt` est ajouté), commit +
   push, déclenche le déploiement, commente et ferme le ticket. En cas d'erreur, il commente et laisse le ticket
   ouvert.

Les étiquettes doivent exister dans le dépôt (GitHub ignore une étiquette inexistante dans un template) : elles
sont créées par `.github/workflows/labels.yml`, lancé à chaque modification de ce fichier sur `main` (ou à la main
depuis l'onglet Actions).

## Relais et appli admin

Le dossier `relais/` est un **deuxième projet**, hébergé à part (Vercel, adresse séparée) : il reçoit les
propositions / modifications / suppressions envoyées depuis l'appli (sans compte) et crée lui-même les tickets
(même format, mêmes Actions), puis sert l'**appli admin** de modération (`/admin/`) où chaque demande est approuvée
ou refusée. Les fenêtres « Proposer », « Modif. » et « Suppr. » n'ont plus que **« Envoyer »** : il n'y a plus de
ticket GitHub ouvert depuis l'appli. Si le relais ne répond pas, l'appli affiche l'erreur et propose de réessayer
plus tard. L'admin a aussi un onglet **Éditeur** : créer, modifier ou supprimer un problème avec **publication directe**
(sans passer par la file de modération), et **activer / désactiver chaque problème pour les courses** (tous activés par
défaut ; `race: false` dans `puzzles.json`). Mise en ligne et fonctionnement : voir [`relais/README.md`](relais/README.md).

## Pièces

Les pièces sont des SVG dans `public/pieces/` (jeu « Cburnett », licence dans `LICENSE.txt`), branchés par **`public/css/pieces.css`**.
Chaque case contient `<div class="pc pc-XY">` (X = `w`/`b`, Y = `K Q R B N P`), qui remplit la case ;
remplacer les SVG (mêmes noms) ou ce fichier suffit à changer le jeu.

## Structure

```
server.js            serveur de fichiers de développement (npm start)
public/index.html    écrans
public/js/chess.js   moteur de règles + calcul du matériel, testable sous Node
public/js/records.js enregistrement, revue, branches (variantes, avec poursuite par l'IA)
public/js/room.js    salle de jeu côté hôte (sièges, pendule, nulle, abandon), testable sous Node
public/js/chat.js    chat des parties en ligne côté hôte (nettoyage, limite, historique), testable sous Node
public/js/chatview.js  fenêtre de chat des parties en ligne (règles de conduite, masquer, ignorer par nom)
public/js/statsdata.js  statistiques anonymes : navigateur / système et événements autorisés (module pur, testable sous Node)
public/js/stats.js   statistiques anonymes : file d'événements et envoi groupé au relais
public/js/livedata.js  parties en direct : corps envoyé à l'administrateur, sans noms (module pur, testable sous Node)
public/js/live.js    parties en direct : consentement, envoi regroupé des coups, retrait (`stop`)
public/js/rules.js   écran « Règles » et fenêtre de règles du menu de partie (textes de docs/regles-appli-echecs.pdf)
public/js/elo.js     calcul de classement Elo (module pur, testable sous Node)
public/js/engineStrength.js  calibration Elo -> réglages du moteur (module pur, testable sous Node)
public/js/multichess.js  règles des échecs à 3 (Yalta) et à 4 (croix), module pur testable sous Node
public/js/multiboard.js  rendu SVG de ces échiquiers
public/js/multi.js   écrans des échecs à plusieurs (réglages, partie) et mode sur un appareil
public/js/multiroom.js  salle des échecs à plusieurs côté hôte (sièges, coups, abandons), testable sous Node
public/js/multionline.js  échecs à plusieurs en ligne (créer / rejoindre, contrôleur réseau)
public/js/engine.js  enveloppe Web Worker autour du moteur Stockfish
public/js/analysis.js classement des coups, précision, commentaires de Hulotte (module pur, testable sous Node)
public/js/coach.js   Hulotte dans l'écran de revue : lancement de l'analyse, bulle, courbe, moments clés
public/js/ai.js      mode de jeu « contre Hulotte » (Stockfish)
public/js/eloChart.js courbe Elo (SVG, sans dépendance)
public/js/eloview.js écran « Classement » et stockage du classement (navigateur)
public/js/net.js     réseau pair-à-pair, bascule d'hôte
public/js/memo.js    aide-mémoire : mise en forme, recherche des enchaînements (module pur, testable sous Node)
public/js/memoview.js écran « Aide-mémoire » et son stockage local (navigateur)
public/js/puzzletree.js arbre de solution des problèmes (branches, format texte, validation), testable sous Node
public/js/puzzles.js écran « Problèmes » (liste publique, résolution, proposition via le relais)
public/js/raceroom.js course de problèmes côté hôte (arbitre, filtres catégories / difficultés), testable sous Node
public/js/race.js    écrans de la course de problèmes (création / rejoindre, course, classement)
public/data/puzzles.json  liste publique des problèmes (modifiée uniquement par l'Action GitHub)
public/js/           util, clock, board, gameview, pendule, local, online, app
public/vendor/       PeerJS (MIT) et Stockfish.js 10 (GPL-3.0)
public/css/          style.css, pieces.css
test/                tests du moteur, de la salle et des problèmes de départ
scripts/puzzle-intake.js  validation + intégration d'un problème proposé (lancé par l'Action GitHub)
scripts/puzzle-common.js  lecture/validation des tickets et publication, partagé par intake et edit
scripts/puzzle-edit.js    modification d'un problème, déclenchée par l'étiquette edit-approved (Action GitHub)
scripts/puzzle-delete.js  suppression d'un problème, déclenchée par l'étiquette delete-approved (Action GitHub)
relais/              2e projet (Vercel) : envoi des demandes, appli admin de modération, voir relais/README.md
.github/workflows/   déploiement GitHub Pages, intégration et suppression des problèmes
.github/ISSUE_TEMPLATE/puzzle.yml  formulaire du ticket « Proposer un problème »
.github/ISSUE_TEMPLATE/delete-puzzle.yml  formulaire du ticket « Supprimer un problème »
.github/ISSUE_TEMPLATE/edit-puzzle.yml    formulaire du ticket « Modifier un problème »
```
