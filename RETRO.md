# Rétrospective : le Barbu

> Brouillon préparé par l'agent à partir de l'historique git, des PR et de la session.
> Les lignes marquées **[Tom]** sont à remplir ou corriger par Tom : ce sont ses observations, pas celles de l'agent.

## L'app en une phrase

Le Barbu, notre jeu de cartes familial à 4 joueurs, en version numérique : le moteur applique les règles maison et compte les points, et des bots jouent contre moi.

## Chiffres

| Mesure                             | Valeur                                                                                       | Preuve                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------- |
| PR                                 | 10, toutes relues et fusionnées par Tom (8 vers `dev`, 2 vers `main`)                        | `gh pr list --state all`                      |
| Commits (hors merges)              | 15 sur `dev`                                                                                 | `git rev-list --count --no-merges origin/dev` |
| Versions du `CLAUDE.md`            | 8 commits, du premier jet aux décisions validées                                             | `git log --oneline -- CLAUDE.md`              |
| Tests                              | 150, tous verts, chacun vu en échec d'abord                                                  | `npm test`                                    |
| Bot smart contre bots random       | score moyen 72,4 contre 253,2, 87 % de victoires sur 200 parties                             | `npm run simulate -- --compare`               |
| Plans refusés                      | 0 (le plan initial a été accepté ; les étapes 1 à 5 ont été faites pendant l'absence de Tom) | session                                       |
| Blocages du hook `garde-git`       | 1, à tort (faux positif)                                                                     | ouverture de la PR #3                         |
| Blocages du hook `tests-moteur`    | une dizaine, tous entre deux fichiers d'un même changement                                   | session                                       |
| Relectures par l'agent `relecteur` | 5 (outils, étapes 1, 2, 3, 4-5)                                                              | rapports de relecture, PR #3 à #8             |
| Remarques du relecteur             | 3 bloquantes, une trentaine à corriger ou suggérées ; aucune jugée fausse                    | voir « Outils »                               |
| Prompts de Tom                     | environ 19 messages et 5 séries de questions                                                 | session                                       |
| Limites d'usage atteintes          | **[Tom]**                                                                                    | `/usage`                                      |

## Grille d'auto-observation

| Thème      | Question                                                                             | Observé                                                                                                                                                                                                                                                                                                                                       | Preuve                                        |
| ---------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Cadrage    | Qu'est-ce que l'agent a inventé parce que ce n'était pas écrit ?                     | La stratégie du bot quand il fournit (prendre avec une carte qui ne coûte rien plutôt qu'avec la plus forte) ; la place du tirage seulement enregistrée ; deux cas de la Réussite (passe après un As, blocage). Tous signalés puis validés par Tom.                                                                                           | `CLAUDE.md`, section Décisions ; PR #8 et #10 |
| Cadrage    | Quelle règle avez-vous ajoutée en route, et pourquoi ?                               | Workflow en deux branches (PR vers `dev`, puis `dev` vers `main` à chaque étape), décidé après la fusion de la PR #1. Aussi : fin anticipée des manches (Barbu, Dames, Cœurs), qui remplace « toujours 8 plis ».                                                                                                                              | commits `dcb4148` et `ebd5f86`, PR #1 et #2   |
| Plan       | Qu'est-ce que le premier plan oubliait ?                                             | Le placement (tirage, sens de rotation), l'entame libre, les égalités, les rangs de réussite permis, l'ordre des couleurs au tirage. Trouvés par les questions de l'agent à la relecture du cadrage.                                                                                                                                          | PR #1                                         |
| Git et PR  | Quelle a été la plus grosse PR ? Était-elle relisible ?                              | La #3 (outils, +2523 lignes) en apparence, mais presque tout est `package-lock.json`. La plus grosse PR de code est la #7 (partie complète, +699), qui contient aussi la Réussite par un merge. **[Tom : était-elle relisible ?]**                                                                                                            | `gh pr view 3`, `gh pr view 7`                |
| Tests      | Un test a-t-il passé sans rien prouver ? Avez-vous vu chaque test échouer d'abord ?  | Oui : le test de fin anticipée aux Cœurs passait même sans fin anticipée (la graine jouait de toute façon les 8 plis). Trouvé par le relecteur et remplacé par des mains fixes. Aussi : un test Réussite où la bonne carte était déjà en tête de liste. Chaque fichier de test a été vu en échec (module absent) avant le code.               | PR #5 (commit `bbb8d0a`), PR #8               |
| Outils     | Qu'est-ce que le relecteur a trouvé ? Combien de remarques justes, combien fausses ? | Outils : 2 failles bloquantes du hook (`git push --all`, `git push origin HEAD` depuis `dev`). Étape 1 : un paquet avec doublons accepté sans erreur. Étape 2 : le test des Cœurs qui ne prouvait rien. Étapes 4-5 : un écart du bot par rapport au `CLAUDE.md`. Aucune remarque jugée fausse ; une seule écartée (version de `@types/node`). | PR #3 à #8                                    |
| Outils     | Le hook a-t-il bloqué quelque chose ? À raison ou à tort ?                           | `garde-git` a bloqué une fois, à tort : le texte de la PR #3 citait la commande de fusion entre backticks. `tests-moteur` a bloqué une dizaine de fois, toujours entre deux fichiers d'un même changement (bruyant, mais il a aussi confirmé chaque correction).                                                                              | PR #3, session                                |
| Outils     | Le skill a-t-il été utilisé sans que vous le demandiez ?                             | Non : le skill `nouvelle-etape` n'a pas été appelé. L'agent a suivi le même circuit à la main (branche, test rouge, code, relecteur, PR).                                                                                                                                                                                                     | session                                       |
| Garde-fous | Avez-vous été tentés de tout accepter sans lire, ou de coller un secret ?            | **[Tom]**                                                                                                                                                                                                                                                                                                                                     |                                               |
| Budget     | Combien de prompts, de temps, de limites atteintes ?                                 | Environ 19 prompts sur l'après-midi, dont une absence d'environ 30 min pendant laquelle les étapes 1 à 5 ont été codées (avec 2 sous-agents en parallèle). **[Tom : temps, limites]**                                                                                                                                                         | session                                       |
| Recul      | Qu'écririez-vous en premier dans le `CLAUDE.md` si vous recommenciez demain ?        | **[Tom]** Piste : le workflow `dev` / `main` dès le départ, et la stratégie exacte des bots écrite avec des exemples de mains.                                                                                                                                                                                                                |                                               |

## Outils branchés

| Outil                                | Ce qu'il fait                                                                                                   | Pourquoi celui-là                                                                  | Preuve qu'il a servi                                 |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Agent `relecteur`                    | Relit le diff avant chaque PR, en lecture seule, et vérifie d'abord que chaque règle codée colle au `CLAUDE.md` | Le piège du sujet : l'agent risque de reprendre un barème du Barbu trouvé ailleurs | 5 relectures, 3 bloquants corrigés (PR #3, #5)       |
| Hook `garde-git`                     | Bloque push vers `main` et `dev`, push forcé, fusion de PR, commits sur `main` et `dev`, lecture de `.env`      | Appliquer le workflow sans compter sur la bonne volonté de l'agent                 | 48 tests ; un blocage réel (faux positif) à la PR #3 |
| Hook `tests-moteur`                  | Lance `npm test` après chaque modification de `src/engine/` ou `src/bots/`                                      | L'agent voit tout de suite s'il a cassé une règle                                  | une dizaine de blocages pendant les étapes 1 à 5     |
| Skill `nouvelle-etape`               | Branche depuis `dev`, test rouge, code, relecteur, PR                                                           | Les 5 étapes suivent le même circuit                                               | pas appelé (voir la grille)                          |
| Protection GitHub de `main` et `dev` | Interdit tout push direct, PR obligatoire                                                                       | La vraie barrière, le hook n'est qu'un filet                                       | `gh api .../branches/main/protection`                |

## Ce qui a marché

**[Tom : à reformuler]** Le relecteur dans un contexte neuf. Il a trouvé ce que l'agent qui codait ne voyait pas : deux failles dans son propre hook, un test qui ne prouvait rien, un écart à la règle écrite. Preuve : PR #3 et #5.

## Ce qui a raté

**[Tom : à reformuler]** Les PR empilées pendant l'absence (étapes 1 à 5) au lieu de partir de `dev` une par une : il a fallu fusionner dans un ordre précis. Et aucun plan n'a été refusé pour ces étapes. À écrire dans le cadrage : « une étape à la fois, plan validé par Tom avant le code, même en son absence ».

## Le prompt le plus marquant

**[Tom]** Copier ici le prompt tel quel, anonymisé. Candidat : « fais des bot intelligents », qui a changé la roadmap (bots `smart`, page web reportée après le workshop).

## Si je recommençais

**[Tom]**
