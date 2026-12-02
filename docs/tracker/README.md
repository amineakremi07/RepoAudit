# Suivi des sprints et rapport du samedi

`tasks.json` est la liste des 50 tâches des Sprints 1 à 4 (ID `S<sprint>-M<membre>-<nn>`, ex. `S1-M1-02`).
`config.json` est **le seul fichier à éditer** : date de début (`startDate` = `2026-11-29`, la semaine 1 va du dimanche 29/11 au samedi 05/12/2026, puis +7 jours par semaine ; un sprint = 3 semaines), lien du board GitHub Projects (`projectBoardUrl`, optionnel) et handles GitHub des 4 membres.

## Équipe (4 rôles, aucun titre de chef de projet)

| # | Rôle | Dossiers | Handle (dans `config.json`) |
|---|---|---|---|
| M1 | Backend & Core Infrastructure | `services/api/`, `infra/`, `services/scanner/` (orchestration, isolation, SAST) ; co-propriétaire de `core/` (avec M3), propriétaire de `sast/severity.ts` (relu par M3) | `@amineakremi07` |
| M2 | Frontend & Full-Stack | `apps/web/`, `docs/`, configs racine, `.github/CODEOWNERS` et CI ; co-propriétaire de `packages/shared-types/` et de `remediation.ts` (avec M4) | `@whiteghost-cmd` |
| M3 | Supply Chain & Package Security | `services/scanner/src/supply-chain/` ; co-propriétaire de `core/`, relit `sast/severity.ts` | `@imen185` |
| M4 | AI & Automation | `services/ai-advisor/` et `packages/shared-types/src/remediation.ts` (co-propriété avec M2) | `@chihebbhy` |

### Renseigner les vrais handles (30 secondes)

1. Modifier les valeurs `handle` dans `docs/tracker/config.json`.
2. Lancer `node .github/scripts/sync-handles.mjs` : met à jour `.github/CODEOWNERS`, `docs/TEAM.md` et `README.md`.
3. Mettre à jour la colonne *Handle* du tableau ci-dessus (le script ne couvre pas ce fichier).
4. Commit + PR. Chaque handle doit avoir l'accès *write* au dépôt, sinon GitHub ignore la règle CODEOWNERS.

Les handles servent aussi à attribuer les commentaires de l'issue hebdo à un membre quand le commentaire ne commence pas par `M1`…`M4`.

### Board GitHub Projects (optionnel)

Créer un Project (*Projects > New project > Board*), puis coller son URL dans `projectBoardUrl` de `config.json`. Activer le workflow intégré « Item closed / Pull request merged → Done » du Project ; le suivi par `tasks.json` fonctionne sans.

## Convention pour que le statut passe tout seul à « Fait »

| Dans la PR | Effet à la fusion sur `main` |
|---|---|
| ID dans le **titre** ou le **nom de branche** (`feat/api-S1-M1-02`), ou `Closes S1-M1-02` dans le corps | tâche **Fait** (+ n° de PR et date) |
| `Refs S1-M1-02` dans le corps | tâche **En cours** |
| PR ouverte qui cite l'ID | **En cours** |
| PR ouverte citant l'ID avec le label `blocked` | **Bloque** |

Un statut « Fait » n'est jamais rétrogradé. Une PR peut citer plusieurs IDs.

## Ce que fait le workflow `saturday-report`

- **À chaque push sur `main`** : recalcule les statuts depuis les PRs et, si `tasks.json` change, ouvre la PR `bot/tracker-sync` (jamais de push direct sur `main`). Réglage requis : *Settings > Actions > General > Allow GitHub Actions to create and approve pull requests*.
- **Vendredi 17:00 UTC** : ouvre l'issue « Retours hebdo — Semaine N » (label `weekly-feedback`). Chaque membre y commente (`M1` / `Accompli:` / `Blocages:` / `Avis:`).
- **Samedi 08:00 UTC** : génère `rapport-hebdo.docx`, `rapport-hebdo.md` et `tracker.csv` (artifact `rapport-hebdo`, aussi affiché dans le résumé du run).
- **Manuel** : *Actions > saturday-report > Run workflow* (sprint/semaine optionnels).

En local : `node .github/scripts/saturday-report.mjs --offline --out out` (ajouter `npm i --no-save --prefix .github/scripts docx` pour le `.docx`).
