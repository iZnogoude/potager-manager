# Contribuer à Potager Manager

Merci de votre intérêt ! Jardinier, développeur ou les deux : toute aide compte, et les
questions dans les issues sont les bienvenues.

## Par où commencer

- Le [cahier des charges](docs/cdc.md) décrit ce que l'application doit devenir, les
  défauts connus et l'ordre des chantiers.
- Les issues étiquetées `bon premier ticket` sont un bon point d'entrée.
- Pas besoin de coder pour aider : signaler un bug, proposer une amélioration, corriger
  une donnée de plante ou une association, relire la documentation.

## Installer le projet

Prérequis : Node.js 22 (22.12 ou plus récent), Git.

```bash
git clone https://github.com/iZnogoude/potager-manager.git
cd potager-manager
npm ci
npm run dev
```

## Façon de travailler

1. Ouvrez ou choisissez une issue avant de commencer, pour éviter de faire deux fois
   le même travail.
2. Créez une branche depuis `main` : `feat/export-json`, `fix/pression-cuve`…
3. Une pull request = un seul sujet. Remplissez le modèle proposé.
4. La CI doit passer : `npm ci` puis `npm run build`. Des tests et un lint s'y
   ajouteront (voir le cahier des charges, section 5).

## Règles du projet

- **Les données restent chez l'utilisateur.** Aucun envoi vers un serveur, aucun
  traqueur. Une fonction qui a besoin du réseau (carte, météo) doit être facultative,
  et l'application doit rester complète sans elle.
- **Hors ligne d'abord** : ce qui est essentiel doit marcher sans réseau.
- **Schéma de données** : tout changement passe par une nouvelle version Dexie avec sa
  migration, pour ne pas casser les données déjà enregistrées par les utilisateurs.
- **Rien de codé en dur pour un lieu** : climat, mois de semis, plantes se règlent dans
  l'application.
- **Licences** : seulement des dépendances et des données compatibles avec l'AGPL-3.0.
  Si une source de données exige un crédit, il doit apparaître dans l'application.
- **Interface et documentation en français.**

## Licence

En contribuant, vous acceptez que votre contribution soit publiée sous la licence du
projet, [AGPL-3.0](LICENSE).
