# Barbu

## Contexte

Version numérique du Barbu, jeu de cartes à 4 joueurs joué en famille, aux règles maison décrites ci-dessous. Une partie réelle dure environ 1h30 ; le but est de jouer seul contre 3 bots dans le navigateur, sans compter les points à la main. Public : moi (Tom) et ma famille, qui connaissent déjà le jeu.

## Règles du jeu (référence unique)

Ces règles sont les seules valables. Les règles du Barbu trouvées ailleurs (autres barèmes, 7 contrats, atout, annonces...) ne s'appliquent pas.

- 4 joueurs, chacun pour soi. Jeu de 32 cartes (7 à As).
- Force des cartes : As > Roi > Dame > Valet > 10 > 9 > 8 > 7. Pas d'atout.
- Distribution une carte à la fois : 8 cartes par joueur.
- But : avoir le MOINS de points à la fin de la partie.
- Chaque joueur fait son contrat à tour de rôle. Un contrat = les 6 jeux, chacun joué une fois, dans l'ordre que choisit le joueur du contrat. Une partie = 4 contrats x 6 jeux = 24 manches.
- À chaque manche : on distribue d'abord, puis le joueur du contrat regarde sa main et choisit le jeu parmi ceux qui lui restent.
- Placement : en début de partie, chaque joueur tire une carte du paquet. La plus petite fait le premier contrat ; la plus grande choisit sa place. À valeur égale, l'ordre des couleurs départage : Pique > Cœur > Carreau > Trèfle. Ensuite tout tourne vers la gauche (contrats et tours de jeu).
- Entame libre : on peut entamer avec n'importe quelle carte, même un cœur au premier pli.
- Fin de partie : le plus petit total gagne ; en cas d'égalité, les joueurs à égalité sont gagnants ex aequo.

### Jeux à plis (Barbu, Dames, Cœurs, Plis, Salade)

- Le joueur du contrat entame le premier pli ; le gagnant d'un pli entame le suivant.
- Obligation de fournir la couleur entamée. Sans cette couleur, on joue n'importe quelle carte.
- Le pli est gagné par la plus forte carte de la couleur entamée.
- La manche s'arrête dès que toutes les cartes qui comptent sont sorties : au Barbu dès que le Roi de cœur est pris, aux Dames dès que les 4 dames sont prises, aux Cœurs dès que les 8 cœurs sont pris. Aux Plis et à la Salade, les plis comptent, donc on joue toujours les 8 plis.

| Jeu | Points | Total par manche |
|---|---|---|
| Barbu | Roi de cœur = 32 | 32 |
| Dames | 8 par dame | 32 |
| Cœurs | 4 par cœur | 32 |
| Plis | 4 par pli | 32 |
| Salade | tout se cumule (Dame de cœur = 8 + 4 = 12) | 128 |

### Réussite

- Le joueur du contrat annonce un rang d'ouverture (ex. « réussite aux 10 »), puis c'est lui qui joue en premier. Les 8 rangs sont permis : aux As la suite ne fait que descendre, aux 7 elle ne fait que monter.
- Une couleur ne s'ouvre au centre qu'avec la carte de ce rang. La suite de cette couleur monte ensuite jusqu'à l'As et descend jusqu'au 7.
- Chacun son tour pose une carte. Poser est obligatoire si on peut ; sinon on dit « passe ».
- Poser un As donne un tour de plus (s'il n'a plus de carte posable, il passe). C'est vrai aussi pour un As qui ouvre une couleur dans une réussite aux As.
- 1er joueur à vider sa main : -32 points. 2e : -16 points. Les deux autres : 0. La manche s'arrête dès que le 2e joueur a vidé sa main.

## Fonctionnalités du MVP

- Le moteur applique les règles ci-dessus et calcule les scores de chaque manche et le total.
- `npm run simulate` fait jouer une partie complète à 4 bots et affiche les totaux et le gagnant.
- Des bots intelligents qui jouent pour avoir le moins de points possible (voir « Bots » ci-dessous).

## Bots

- Deux niveaux : `random` (une carte légale au hasard, sert de référence pour les tests) et `smart` (les règles ci-dessous).
- Un bot ne triche jamais : il ne voit que sa main, les cartes déjà jouées, le pli en cours et les scores. Jamais la main des autres.
- Un bot ne joue que des coups légaux, fournis par le moteur.
- Stratégie `smart` dans les jeux à plis :
  - quand il fournit : parmi les cartes qui ne prennent pas le pli, donner la plus chère selon le jeu, sinon la plus forte ; s'il prend forcément, prendre avec sa plus forte carte qui ne coûte rien (il garde le Roi de cœur ou sa dame pour une défausse) ;
  - quand il n'a pas la couleur : se défausser de la carte la plus chère selon le jeu (Roi de cœur, puis dames, puis cœurs), sinon de sa plus forte carte ;
  - quand il entame : jouer une petite carte dans une couleur où il a peu de risque de prendre ; il tient compte des cartes déjà tombées.
- Stratégie `smart` à la Réussite : poser un As s'il le peut (tour de plus), sinon une carte qui débloque ses autres cartes, et éviter d'ouvrir une suite qui ne sert qu'aux adversaires.
- Choix du jeu pendant son contrat : regarder sa main et choisir le jeu où elle est la moins risquée. Rang de réussite : le rang dont il a le plus de cartes (au moins 2 si possible).

## Non-objectifs

Ce que l'app ne fait pas, même si ça semble utile. Ne pas le proposer sans qu'on le demande.

- Pas de multijoueur en ligne, pas de comptes, pas de serveur, pas de sauvegarde.
- Pas d'IA par apprentissage ni de recherche exhaustive (pas de réseau de neurones, pas de Monte-Carlo) : les bots `smart` suivent des règles écrites et lisibles.
- Pas de variantes : ni 3 ou 5 joueurs, ni 52 cartes, ni autre barème, ni annonces.
- Pas de framework UI ni de bibliothèque d'animation : HTML, CSS et TypeScript seulement. Les animations de la page web utilisent l'API Web Animations du navigateur.

## Contraintes techniques

- Langage : TypeScript strict, Node 24.
- Bibliothèques : Vite (dev et build), vitest, tsx (pour `simulate`). Rien d'autre sans demander.
- `src/engine/` : moteur pur, aucun accès au DOM. Le hasard est passé en paramètre (rng) pour des tests déterministes.
- `src/ui/` : la page web, branchée sur le moteur.
- Données : aucune persistance, tout est en mémoire.
- Lancer l'app : `npm run dev`
- Simulation : `npm run simulate`
- Lancer les tests : `npm test` (doit passer avant toute PR)

## Style

- Code, noms et commentaires en anglais ; textes affichés au joueur en français.
- Pas de tirets longs, pas d'émojis, guillemets droits dans le code.
- Jamais d'échec silencieux : un coup illégal lève une erreur avec un message clair.

## Workflow

- Branches : `main` (versions stables) et `dev` (intégration). Jamais de commit ni de push direct sur l'une ou l'autre.
- Une branche par changement (`feature/...`, `fix/...`, `chore/...`, `docs/...`), créée depuis `dev` à jour, avec une PR vers `dev`.
- Quand une étape de la roadmap est terminée (critère « fait quand » vérifié), l'humain ouvre et fusionne une PR `dev` -> `main`. L'agent ne vise jamais `main` avec une PR.
- Commits au format Conventional Commits (`feat: ...`, `fix: ...`, `test: ...`).
- Pour chaque changement : un test qui échoue d'abord (montrer la sortie), puis le code, puis la suite complète.
- Seul l'humain fusionne (dans `dev` comme dans `main`), après relecture du diff.
- Priorités : 1. des tests rouges sur `dev` ou `main` se réparent avant tout ; 2. l'étape en cours de la roadmap ; 3. le reste.

## Outils : quand les utiliser

- Après toute modification de code, avant la PR : lancer l'agent `relecteur` et traiter ses remarques.
- Pour démarrer une étape de la roadmap : utiliser le skill `nouvelle-etape`.
- Hook `garde-git` (PreToolUse, Bash) : bloque push vers main ou dev (y compris `HEAD`, `--all`, `--mirror`, suppression), push forcé, `gh pr merge`, commit/merge/rebase/cherry-pick/revert quand on est sur main ou dev, et toute commande qui cite un fichier `.env` (sauf `.env.example`). Faux positif connu : un message de commit qui contient « .env » est refusé, le reformuler.
- Limites de `garde-git` : c'est un filet sur le texte de la commande, pas une barrière (`bash -c`, jokers comme `.e*`, `gh api .../merge` passent). La vraie barrière est la protection de main et dev sur GitHub. Les hooks ont besoin de `python3` dans le PATH.
- Hook `tests-moteur` (PostToolUse, Edit/Write dans `src/engine/` ou `src/bots/`) : lance `npm test` et renvoie l'échec.
- Les tests des hooks sont dans `tests/hooks/` et tournent avec `npm test`.
- Une consigne donnée deux fois dans la conversation est écrite ici, section Décisions, avec sa date.

## Garde-fous

- Ne jamais lire, afficher ni commiter de fichier `.env` ou de secret.
- Ne jamais lancer `git push --force`, ni fusionner dans `dev` ou `main`.
- Demander avant d'installer une dépendance.
- Ne jamais inventer une règle du jeu : si un cas n'est pas couvert ci-dessus, poser la question.
- Pas de données personnelles réelles dans les exemples ni les tests (joueurs : "Nord", "Est", "Sud", "Ouest").

## Roadmap

### Étape 1 : cartes et plis
- Objectif : paquet, distribution, règle « fournir », gagnant du pli.
- Livrables : `src/engine/cards.ts`, `deal.ts`, `trick.ts` et leurs tests.
- Fait quand : `npm test` passe, avec des tests pour 4 x 8 cartes distinctes, un coup refusé quand on a la couleur, et l'As qui gagne le pli.

### Étape 2 : les 5 jeux à plis et leur score
- Objectif : jouer une manche à plis (jusqu'à sa fin, anticipée ou non) et la compter selon le jeu.
- Livrables : `src/engine/scoring.ts` et ses tests.
- Fait quand : des tests vérifient que la somme des points d'une manche vaut 32 (128 en Salade), que la Dame de cœur vaut 12 en Salade, et que la manche s'arrête au bon moment (Barbu juste après la prise du Roi de cœur, Dames après la 4e dame, Cœurs après le 8e cœur, 8 plis aux Plis et à la Salade).

### Étape 3 : Réussite
- Objectif : jouer une manche de réussite.
- Livrables : `src/engine/reussite.ts` et ses tests.
- Fait quand : des tests couvrent l'ouverture avec le seul rang annoncé, la suite qui monte et descend, le passe refusé si une carte est posable, le tour de plus après un As, et les scores -32 / -16.

### Étape 4 : partie complète avec bots `random`
- Objectif : enchaîner les 4 contrats et désigner le gagnant.
- Livrables : `src/engine/game.ts`, `src/bots/random.ts`, script `simulate`.
- Fait quand : `npm run simulate` joue 24 manches et affiche totaux et gagnant ; un test fait tourner 100 parties (100 graines) sans erreur.

### Étape 5 : bots `smart`
- Objectif : des bots qui jouent pour perdre le moins de points.
- Livrables : `src/bots/smart.ts` et ses tests.
- Fait quand : des tests de situation passent (ex. aux Dames, sans la couleur, il se défausse de sa dame ; il ne prend pas un pli quand il peut l'éviter ; à la Réussite il pose un As s'il le peut) ; et `npm run simulate -- --compare` montre, sur 200 parties à graine fixe (1 `smart` contre 3 `random`), un score moyen du `smart` plus bas que celui des `random`.

## Suite (après le workshop)

### Page web
- Objectif : jouer contre 3 bots `smart` dans le navigateur.
- Livrables : `index.html`, `src/ui/`.
- Fait quand : avec `npm run dev`, je joue une manche complète contre 3 bots, seules les cartes légales sont cliquables et le score se met à jour ; je commence à une place attitrée (Sud) et, si je tire la plus grande carte au tirage, je peux échanger ma place avec un autre joueur.

## Décisions prises en route

- 11/12 : à la Réussite, c'est le joueur du contrat qui pose en premier, comme dans les autres jeux. (origine : Tom)
- 11/12 : la Réussite s'arrête dès que le 2e joueur a vidé sa main. (origine : Tom)
- 11/12 : une manche à plis s'arrête dès que toutes les cartes qui comptent sont sorties, au lieu de jouer les 8 plis (sauf Plis et Salade). Remplace la règle « toujours 8 plis ». (origine : Tom, en relisant le cadrage)
- 11/12 : bots intelligents au lieu de bots au hasard ; la page web passe après le workshop pour garder 5 étapes. (origine : Tom)
- 11/12 : le joueur du contrat regarde sa main avant de choisir le jeu. (origine : Tom)
- 11/12 : placement par tirage de cartes, rotation vers la gauche, entame libre, ex aequo en cas d'égalité, réussite possible aux 8 rangs. (origine : questions de l'agent à la relecture du cadrage)
- 11/12 : aux Cœurs, la manche s'arrête après le 8e cœur. (origine : extension de l'agent à partir de la règle des Dames, confirmée par Tom)
- 11/12 : au tirage de placement, à valeur égale, Pique > Cœur > Carreau > Trèfle. Cet ordre ne sert qu'au tirage : en jeu, aucune couleur n'est plus forte qu'une autre. (origine : Tom, question de l'agent)
- 11/12 : workflow en deux branches, les PR de l'agent visent `dev`, et `dev` part vers `main` à la fin de chaque étape de la roadmap. Remplace « PR directement vers main ». (origine : Tom, après la fusion de la PR #1)
- 11/12 : stratégie `smart` quand il fournit, modifiée par l'agent par rapport à la première version (« la plus forte carte qui ne prend pas » / « sa plus forte carte de la couleur ») : elle aurait fait prendre le Roi de cœur au Barbu alors qu'une autre carte suffisait. (origine : agent, signalée par le relecteur ; validé par Tom : « je joue comme ça »)
- 11/12 : au tirage, la place choisie par la plus grande carte est seulement enregistrée : les places sont équivalentes pour des bots. À brancher avec la page web. (origine : agent ; validé par Tom) Complétée le 11/12 par l'échange de place de la page web, ci-dessous.
- 11/12 : Réussite, cas non écrits tranchés par l'agent : un passe après le tour de plus d'un As est enregistré comme un passe ; si tous les joueurs restants passent d'affilée (impossible avec une vraie donne), erreur « blocked ». (origine : sous-agent de l'étape 3 ; validé par Tom, le blocage est impossible avec une vraie donne)
- 11/12 : on garde le barème maison (32/128) et non ceux trouvés en ligne. (origine : Tom, comparaison avec regles-du-jeu.net, BGA, Wikipedia)
- 11/12 : page web, placement : le joueur humain arrive à une place attitrée (Sud), puis on fait le tirage ; la plus grande carte peut échanger sa place avec n'importe quel autre joueur. (origine : Tom)
- 11/12 : page web, un bot qui tire la plus grande carte n'échange pas sa place (les places sont équivalentes pour des bots). (origine : agent ; validé par Tom)
- 11/12 : page web, animations demandées : le paquet au centre et la distribution avant chaque jeu, chaque carte jouée qui part du joueur vers le centre (un joueur après l'autre), le pli qui part vers celui qui le prend ; le jeu choisi par le joueur du contrat bien visible. Remplace « pas d'animations » dans les non-objectifs. (origine : Tom)
