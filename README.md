# Potager Manager

Application libre pour concevoir et suivre un potager en permaculture : plan du terrain
en terrasses, planches, arbres, cuves de récupération d'eau, poulailler, et
dimensionnement d'un arrosage gravitaire.

- **Vos données restent chez vous** : pas de serveur, pas de compte. Tout est stocké
  dans votre navigateur (IndexedDB).
- **Hors ligne** : application web installable (PWA), utilisable au jardin sans réseau.
- **Libre** : licence [AGPL-3.0](LICENSE). Les contributions sont bienvenues.

> **État : prototype.** Le plan, l'arrosage et l'administration fonctionnent, mais il
> manque encore la sauvegarde (export/import) et plusieurs défauts sont connus. Ne
> comptez pas encore dessus pour garder vos données : vider les données du navigateur
> efface tout. Le détail est dans le [cahier des charges](docs/cdc.md).

## Fonctionnalités actuelles

- **Assistant de démarrage** en 7 étapes : terrain, orientation, position, terrasses,
  cuves IBC, poulailler.
- **Plan interactif** : zoom à la molette, déplacement (clic molette ou Ctrl + glisser),
  sélection et déplacement des objets, filtres par type.
- **Arrosage** : stock d'eau total, pression gravitaire par planche, matériel et avertissement
  quand la pression est sous son minimum, besoin en eau des planches, autonomie et remplissage des cuves.
- **Administration** : terrasses, cuves, poulailler, base de plantes, races de poules.

Ce qui vient ensuite (cultures par planche, calendrier cultural, associations de
plantes, carte…) est décrit et priorisé dans le [cahier des charges](docs/cdc.md).

## Lancer le projet

Prérequis : [Node.js](https://nodejs.org/) 20 ou plus récent.

```bash
npm ci
npm run dev
```

Puis ouvrir l'adresse affichée (par défaut `http://localhost:5173/potager-manager/`).

Construire la version de production : `npm run build` (résultat dans `dist/`).

## Structure du code

```
src/
├── main.jsx                 # Point d'entrée, styles globaux
├── App.jsx                  # Choix de l'écran (assistant, plan, arrosage, admin)
├── AppContext.jsx           # État global et chargement des données
├── db/database.js           # Schéma Dexie (IndexedDB) et données de départ
├── components/
│   ├── wizard/Wizard.jsx    # Assistant de démarrage
│   ├── canvas/              # Plan (GardenCanvas) et barre d'outils (Toolbar)
│   ├── panels/RightPanel.jsx# Panneau latéral, éditeur par type d'objet
│   ├── arrosage/            # Écran arrosage
│   └── admin/               # Écran administration
└── styles/                  # CSS par écran
```

## Contribuer

Lisez le [guide de contribution](CONTRIBUTING.md). Les idées et les bugs passent par les
[issues](../../issues).

## Licence

[GNU Affero General Public License v3.0](LICENSE). Vous pouvez utiliser, modifier et
redistribuer ce logiciel ; toute version modifiée, y compris mise en ligne, doit être
publiée sous la même licence avec son code source.
