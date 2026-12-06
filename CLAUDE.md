# CLAUDE.md — Potager Manager

Application web libre (AGPL-3.0) pour concevoir et suivre un potager en permaculture :
plan du terrain, cultures, associations, arrosage gravitaire. Hors ligne, sans serveur,
données dans le navigateur (IndexedDB).

Les exigences de référence sont dans `docs/cdc.md` (numéros F0.x, F1.x, F2.x, défauts
Dx, feuille de route par lots). Le guide des contributeurs est `CONTRIBUTING.md`.

## Agent skills

### Issue tracker

Tickets et specs dans les GitHub Issues de `iZnogoude/potager-manager` (CLI `gh`) ; le
CDC `docs/cdc.md` fait foi pour les exigences. Voir `docs/agents/issue-tracker.md`.

### Triage labels

Les cinq étiquettes par défaut : `needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`. Voir `docs/agents/triage-labels.md`.

### Domain docs

Un seul contexte : `CONTEXT.md` (créé à la demande) + `docs/adr/` à la racine. Voir
`docs/agents/domain.md`.
