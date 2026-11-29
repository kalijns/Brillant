# Brillant — analyse de parties d'échecs

Application web d'analyse de parties, inspirée de l'analyse Lichess et du Bilan de partie de
chess.com. **Tout tourne dans le navigateur** : Stockfish est compilé en WebAssembly et exécuté
dans un Web Worker, sans serveur ni compte.

## Fonctionnalités

- **Import** d'un PGN (collé, glissé-déposé ou fichier `.pgn`) ou d'une FEN, avec détection
  automatique. Les en-têtes, commentaires, NAG et variantes sont gérés (seule la ligne principale
  est gardée). Si le fichier contient plusieurs parties, on choisit laquelle ouvrir.
- **Messages d'erreur précis** : coup illégal (numéro, camp, ligne), FEN malformée (champ fautif),
  variante ou commentaire non fermé…
- **Analyse de partie** automatique (profondeur réglable, 18 par défaut) avec barre de
  progression. L'interface reste utilisable pendant l'analyse. La position affichée est
  analysée en MultiPV 3 (trois meilleures lignes).
- **Classification** de chaque coup (meilleur, bon, imprécision, erreur, gaffe, forcé) et
  **précision** de chaque joueur selon la méthode Lichess. Dans le bilan, un clic sur un nombre
  mène au coup suivant de cette catégorie.
- **Mise en page** : sur grand écran tout tient dans la fenêtre (seule la liste des coups
  défile) ; sur téléphone, une colonne dans l'ordre échiquier, commentaire, moteur, coups.
- **Échiquier** : navigation au clavier, retournement, coups au glisser-déposer ou au clic-clic,
  barre d'évaluation, flèche du meilleur coup.
- **Commentaire du coup** : sur un coup imprécis, le meilleur coup (flèche verte) et la ligne du
  moteur. Un clic sur la ligne l'ouvre en variante.
- **Variantes manuelles** depuis n'importe quelle position, avec analyse en direct. La partie
  d'origine n'est jamais modifiée.
- **Courbe d'évaluation** (Win% ou ±10 pions) : cliquable, avec gaffes et erreurs marquées.
- **Export PGN annoté** : `[%eval]`, classification en commentaire, NAG `$6` `$2` `$4`
  (?!, ?, ??) et meilleure ligne en variante sur les coups imprécis.

## Installation et lancement

Prérequis : Node.js 20 ou plus récent.

```bash
npm install        # copie aussi Stockfish dans public/stockfish (script postinstall)
npm run dev        # http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run build      # build statique dans dist/
npm run preview    # sert le build
```

Le dossier `dist/` est entièrement statique : il peut être servi par n'importe quel hébergeur de
fichiers (GitHub Pages, Netlify, `python -m http.server`…), y compris depuis un sous-dossier.

### Raccourcis clavier

| Touche | Action |
|---|---|
| ← / → | coup précédent / suivant |
| ↑ / Début | position initiale |
| ↓ / Fin | dernière position |
| F | retourner l'échiquier |

## Architecture

```
src/
├─ core/                    logique pure, sans React, testée unitairement
│  ├─ constants.ts          profondeur, MultiPV, seuils de classification, formules
│  ├─ types.ts              Game, MoveRecord, Result<T>
│  ├─ parsing/              pgn.ts (tokeniseur + découpe multi-parties), fen.ts, input.ts
│  ├─ chess/moves.ts        jouer un coup, UCI ↔ SAN, formatage des lignes
│  ├─ eval/                 score, winPercent, classify, accuracy, report (bilan)
│  └─ export/annotatedPgn.ts
├─ engine/
│  ├─ uci.ts                parsing typé des lignes « info » et « bestmove »
│  ├─ UciEngine.ts          wrapper UCI : file de recherches, annulation, MultiPV
│  └─ analysis.ts           analyse d'une partie sur un pool de moteurs
├─ state/
│  ├─ session.ts            reducer : partie + variante + curseur (testé)
│  └─ useAnalysis.ts        hooks : moteurs, cache d'évaluations, analyse en direct / de partie
└─ ui/                      composants React
```

## Choix techniques

- **Stockfish 19 « lite single-thread »** (paquet npm `stockfish`, ~1,8 Mo de WASM). La version
  multi-thread exigerait les en-têtes COOP/COEP (SharedArrayBuffer), ce qui empêche un
  hébergement statique simple. La version complète pèse ~95 Mo. Le script
  `scripts/copy-stockfish.mjs` copie le moteur dans `public/stockfish/` à l'installation.
- **Analyse parallèle** : la partie est répartie sur un pool de moteurs mono-thread, un par cœur
  disponible moins deux, au plus 8 (`navigator.hardwareConcurrency`). Chaque moteur prend la
  prochaine position libre. Un moteur supplémentaire analyse la position affichée, ce qui permet
  de naviguer et d'explorer des variantes pendant l'analyse. On obtient le gain du multi-cœur
  sans exiger les en-têtes COOP/COEP.
- **MultiPV 1 pour la partie, MultiPV 3 pour la position affichée** : le bilan (classification,
  précision, meilleur coup, export) n'utilise que la meilleure ligne, et le MultiPV 3 est environ
  4 fois plus lent à la profondeur 18. L'analyse de partie se fait donc en MultiPV 1. En
  naviguant, la position affichée est réanalysée en MultiPV 3 pour le panneau « lignes du
  moteur » (la meilleure ligne s'affiche tout de suite, les deux autres en ~0,2 s). Ces
  résultats sont gardés à part et ne remplacent pas l'évaluation de la partie à profondeur
  égale : le bilan ne change pas quand on navigue.
- **Arrêt anticipé sur mat** : dès que la meilleure ligne annonce « mat en N » à une profondeur
  ≥ 2N + 6, la recherche s'arrête. Sans cela, Stockfish peut passer plus de deux minutes sur une
  position de mat en 1 à pousser les lignes secondaires du MultiPV, alors que le Win% vaut déjà
  100 % ou 0 %.
- **Wrapper UCI typé et sérialisé** : une seule recherche à la fois par moteur. Annuler envoie
  `stop` et attend le `bestmove` avant de lancer la suite, pour ne jamais mélanger les sorties de
  deux recherches. Les scores `lowerbound`/`upperbound` sont ignorés. Le Worker est injecté via
  une interface `WorkerLike`, ce qui permet de tester le wrapper avec un faux moteur.
- **Scores toujours stockés du point de vue des Blancs**, convertis depuis le point de vue UCI
  (camp au trait). La classification les ramène au point de vue du joueur qui vient de jouer.
- **Cache d'évaluations par FEN**, partagé par l'analyse de partie et l'analyse en direct. Une
  évaluation n'est remplacée que par une plus profonde. Relancer à une profondeur inférieure est
  donc instantané.
- **Positions terminales** (mat, pat, matériel insuffisant, règle des 50 coups) : évaluées
  directement avec chess.js, sans moteur.

### Formules

- **Win%** (Lichess) : `50 + 50 × (2 / (1 + exp(−0.00368208 × cp)) − 1)`. Les centipions sont
  bornés à ±1000 avant conversion, comme sur Lichess. Un mat vaut 100 % pour le vainqueur et 0 %
  pour le perdant.
- **Perte d'un coup** = Win%(position avant, meilleur coup) − Win%(position après), pour le joueur
  qui a joué, bornée à 0.
- **Classification** (seuils dans `src/core/constants.ts`) :
  coup forcé si un seul coup légal ; meilleur si c'est le premier coup du moteur ; sinon gaffe
  ≥ 15, erreur ≥ 10, imprécision ≥ 5, bon en dessous.
- **Précision d'un coup** : `103.1668 × exp(−0.04354 × perte) − 3.1669`, bornée à [0, 100].
- **Précision de la partie** (agrégation Lichess) : moyenne de deux moyennes. La première est
  pondérée par la volatilité (écart-type du Win% sur une fenêtre glissante de 2 à 8 positions,
  borné à [0,5 ; 12]). La seconde est harmonique : elle sanctionne fortement les gaffes. Pour que
  la moyenne harmonique reste définie, chaque précision y est prise avec un plancher de 1.

### Limites connues

- Une promotion jouée sur l'échiquier se fait automatiquement en dame.
- Durée indicative à la profondeur 18 sur un i7-12700H (8 moteurs) : de 3 à 8 s pour une partie
  courte (la position la plus difficile fixe la durée). Sur une machine à 4 cœurs (2 moteurs),
  compter environ 4 fois plus.
- Une classification fondée sur l'écart entre la 1re et la 2e ligne (« seul bon coup »,
  « brillant ») demanderait de repasser l'analyse de partie en MultiPV 2 ou plus
  (`GAME_MULTI_PV` dans `src/core/constants.ts`).
- À profondeur fixe, Stockfish n'est pas parfaitement déterministe : le résultat dépend de ce que
  contient sa table de hachage. D'une analyse à l'autre, un coup limite peut donc changer de
  catégorie (imprécision ↔ erreur) et la précision varier d'un ou deux points.
- Une seule variante manuelle est conservée à la fois (jouer un autre coup la remplace).

## Licences

- **Stockfish** est distribué sous licence **GNU GPL v3**
  (https://github.com/official-stockfish/Stockfish). Le build WebAssembly provient du projet
  [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL v3). Les fichiers du moteur sont
  servis tels quels depuis `public/stockfish/`. Le texte de la licence est inclus dans le paquet
  (`node_modules/stockfish/Copying.txt`). Distribuer cette application avec Stockfish implique de
  respecter la GPL v3, et notamment de rendre accessible le code source correspondant.
- chess.js : licence BSD-2-Clause. react-chessboard : licence MIT.
