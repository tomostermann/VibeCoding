---
name: nouvelle-etape
description: Démarre une étape de la roadmap de CLAUDE.md (branche depuis dev, test qui échoue d'abord, code, relecture, PR vers dev). À utiliser quand on commence une nouvelle étape ou fonctionnalité du Barbu.
---

# Démarrer une étape de la roadmap

1. Relis l'étape dans la section Roadmap de CLAUDE.md, en particulier son critère « Fait quand », et les règles du jeu qu'elle touche.
2. Si une règle nécessaire n'est pas écrite dans CLAUDE.md, arrête-toi et pose la question. N'invente rien.
3. Mets `dev` à jour (`git fetch` puis branche depuis `origin/dev`) et crée `feature/<nom-court>`.
4. Écris d'abord le ou les tests qui traduisent le critère « Fait quand ». Lance `npm test` et montre qu'ils échouent, avec la sortie exacte.
5. Écris le code minimal pour les faire passer, puis lance toute la suite (`npm test`).
6. Lance l'agent `relecteur`, traite ses remarques BLOQUANT et À CORRIGER, et explique celles que tu écartes.
7. Pousse la branche et ouvre une PR vers `dev` (jamais vers `main`).
8. Résume pour l'humain : ce qui a changé, comment vérifier le critère « Fait quand » à la main, ce qui n'a pas été testé.
9. Ne fusionne pas : l'humain relit et fusionne.
