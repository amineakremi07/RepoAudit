# Suivi des sprints et rapport du samedi

`tasks.json` est la liste des 50 tâches des Sprints 1 à 4 (ID `S<sprint>-M<membre>-<nn>`, ex. `S1-M1-02`).
`config.json` contient la date de début du projet (`startDate`, à renseigner au format `AAAA-MM-JJ`), la durée d'un sprint et les handles GitHub des 4 membres.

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
