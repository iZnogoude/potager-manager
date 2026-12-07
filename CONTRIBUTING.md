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
4. La CI doit passer : `npm ci`, `npm run lint`, `npm test`, `npm run build`, puis
   les contrôles `npm run verifier:confidentialite` et `npm run verifier:licences`. Une
   pull request dont l'un de ces contrôles échoue ne doit pas être fusionnée.

## Tests et lint

```bash
npm test            # lance les tests une fois (Vitest)
npm run test:watch  # relance les tests à chaque modification
npm run lint        # ESLint (React, hooks)
```

- Les tests vivent à côté du code (`*.test.js`). Une base IndexedDB simulée
  (`fake-indexeddb`, chargée par `src/test/setup.js`) est disponible : le code qui
  utilise Dexie se teste sans navigateur. Videz les tables au début de chaque test.
- Le lint garde 33 avertissements hérités du code antérieur (imports et variables
  inutilisés, apostrophes dans le JSX, trois règles des hooks dans `GardenCanvas.jsx`).
  `npm run lint` échoue s'ils deviennent plus nombreux : **ne l'augmentez pas**, et
  baissez le plafond (`--max-warnings` dans `package.json`) quand vous en corrigez.

## Règles du projet

- **Accessibilité** (CDC §5) : tout se fait au clavier hors du plan dessiné, chaque
  bouton à icône a un libellé (`aria-label`), chaque champ un libellé visible ou
  `aria-label`, le focus est visible, Échap ferme menus et fenêtres. **Tout nouvel
  écran, onglet, menu ou fenêtre doit être ajouté à `src/a11y/pages.test.jsx`** (rendu
  puis `ok(container)`, qui lance axe-core) ; `npm test` échoue sur une violation. Les
  couleurs de texte viennent des variables de `global.css` ; leur contraste (AA, 4,5:1) est
  vérifié par `src/a11y/contraste.test.js` : un nouveau couple texte / fond s'y ajoute.

- **Les données restent chez l'utilisateur.** Aucun envoi vers un serveur, aucun
  traqueur. Une fonction qui a besoin du réseau (carte, météo) doit être facultative,
  et l'application doit rester complète sans elle.
- **Nouvelle destination réseau** : elle passe d'abord par `src/data/destinations-reseau.json`
  (hôte exact, directive, ce qui est envoyé), qui alimente la CSP du build, puis par le
  tableau de `docs/reseau.md`. Rien d'autre n'est autorisé : aucune ressource externe
  (police, image, script, feuille de style), aucun traqueur, aucune mesure d'audience. Après
  `npm run build`, `npm run verifier:confidentialite` (lancé par la CI) échoue sinon.
- **Hors ligne d'abord** : ce qui est essentiel doit marcher sans réseau.
- **Schéma de données** : tout changement passe par une nouvelle version Dexie avec sa
  migration, pour ne pas casser les données déjà enregistrées par les utilisateurs.
  Concrètement : ajouter une entrée à `SCHEMAS` dans `src/db/database.js` (jamais
  modifier une version existante), avec sa fonction `upgrade` si les données doivent
  être transformées. La même migration s'applique aux fichiers de sauvegarde anciens à
  l'import. Une nouvelle table reçoit aussi sa règle de fusion dans `REGLES_FUSION`
  (`src/db/sauvegarde.js`) ; un test échoue tant qu'elle manque.
- **Données de jardinage** (CDC §5 Fiabilité) : le catalogue de plantes vit dans
  `src/data/plantes.json`, ses sources dans `src/data/sources.json`. Chaque valeur est un
  objet qui porte sa `source` (l'`id` d'une entrée de `sources.json`, qui donne le niveau
  de preuve : prouvé, reconnu, tradition, mythe). Une fiche dont une valeur n'a pas de
  source connue est refusée au chargement, et `npm test` échoue. Une valeur que la source
  ne donne pas s'omet : l'application affiche « non renseigné », elle ne devine pas. Les
  unités sont converties (cm, °C) ; les semaines de semis et de plantation se comptent
  par rapport à la dernière gelée (négatif = avant). Pour une nouvelle source : ajouter
  son entrée (titre, nom court, auteur, URL, date de lecture, niveau, droits).
  Les associations vivent dans `src/data/associations.json` : deux groupes de plantes
  (par leur `cle`), une relation, un mécanisme si la source en donne un, un niveau de
  preuve, l'affirmation, ce que la source montre vraiment (`constat`) et la source. Une
  association incomplète est refusée au chargement. Une tradition n'est jamais écrite
  comme un fait : l'écran ajoute « Selon la tradition (non démontré) ».
  Les fiches ravageurs, maladies et auxiliaires vivent dans `src/data/ravageurs.json` :
  textes rédigés pour le projet (jamais copiés), plantes touchées par leur `cle`, seulement
  celles que la source désigne, `page` lue chez la source, et un niveau de preuve par
  méthode. Un remède que la source dit non démontré est une `tradition`. Pas de pesticide
  minéral (cuivre, soufre). Un auxiliaire cite les ravageurs qu'il combat (`contre`).
  Les types de matériel d'arrosage vivent dans `src/data/materiel.json` : une plage est
  le chiffre d'un modèle précis, en bar, avec le texte `annonce` et sa `source` (niveau
  « fabricant »). Un type sans chiffre publié le dit (`sansPlage`).
- **Rien de codé en dur pour un lieu** : climat, mois de semis, plantes se règlent dans
  l'application.
- **Licences** : seulement des dépendances et des données compatibles avec l'AGPL-3.0.
  Si une source de données exige un crédit, il doit apparaître dans l'application.
  L'écran « À propos » tire la liste des licences livrées de `scripts/licences.mjs` ;
  `npm run verifier:licences` (lancé par la CI après le build) échoue sinon.
- **Garde-fous de saisie** : les bornes des champs numériques (dimensions, altitudes,
  capacités, hauteurs) sont dans `src/data/bornes.json`, pas dans le code. Pour les
  changer, modifiez `min` / `max` de la ligne concernée ; `npm test` vérifie leur cohérence.
- **Interface et documentation en français.**

## Licence

En contribuant, vous acceptez que votre contribution soit publiée sous la licence du
projet, [AGPL-3.0](LICENSE).
