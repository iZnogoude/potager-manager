# Cahier des charges — Potager Manager

*Première version rédigée le 06/12/2026, à la reprise du projet. Il n'existait pas de CDC
avant : ce document part du README de la v1 (liste des fonctionnalités visées), du code
de la v2 et d'un test de l'application faite le même jour. Il est fait pour évoluer :
chaque décision prise est datée en section 10.*

---

## 1. Vision

Une application libre pour **concevoir et suivre un potager en permaculture** : le plan
du terrain (terrasses, planches, arbres, cuves, poulailler), ce qu'on y cultive et quand,
les bonnes et mauvaises associations de plantes, et le dimensionnement d'un arrosage
gravitaire à partir de cuves de récupération d'eau.

Trois principes non négociables :

1. **Les données restent chez le jardinier.** Pas de serveur, pas de compte : tout est
   stocké dans le navigateur (IndexedDB). Rien ne sort du poste sans action volontaire.
2. **Utilisable au jardin, hors ligne.** Application web installable (PWA) qui
   fonctionne sans réseau une fois chargée.
3. **Libre.** Code sous licence AGPL-3.0 : toute version modifiée, y compris hébergée en
   ligne, doit publier son code. Le projet est ouvert aux contributions.

## 2. Pour qui

- **Cible : jardiniers francophones**, du potager familial au petit terrain en
  permaculture. Interface en français.
- Le terrain du mainteneur (Sud-Ouest, sol argileux, terrasses, cuves IBC, poulailler)
  sert de **cas de référence pour les tests**, mais rien ne doit être codé en dur pour
  un lieu : localisation, climat et plantes se règlent dans l'application.

## 3. État des lieux de la v2 (06/12/2026)

La v2 est une réécriture complète de la v1 (archivée à part) : React 18 + Vite,
Dexie.js, canvas HTML5 natif, vite-plugin-pwa. ~3 100 lignes (CSS compris).
Elle compile et démarre sans erreur ; aucune dépendance de production vulnérable
(`npm audit --omit=dev`).

### Ce qui marche
| Module | Contenu |
|---|---|
| Assistant de démarrage | 7 étapes : bienvenue, terrain (nom, dimensions, orientation nord), GPS, niveaux/terrasses, cuves IBC, poulailler, récapitulatif |
| Plan (canvas) | Zoom molette, déplacement (clic molette ou Ctrl + glisser), sélection, déplacement d'objets, filtres par type, boussole nord |
| Panneau latéral | Éditeur par type d'objet : planche (dimensions, état de raccordement à l'eau), niveau, cuve, arbre, poulailler (occupants, ponte estimée) |
| Arrosage | Stock total des cuves, pression par cuve, schéma logique, inventaire du matériel d'arrosage |
| Administration | Terrain, niveaux, cuves, poulailler, base de plantes (10 plantes de départ), races de poules (8 races) |

### Ce qui est annoncé mais pas fait
- Onglet **Cultures** d'une planche : affiche « disponible dans la prochaine version ».
- **Associations de plantes** : 6 associations sont chargées en base, mais aucun écran
  ne les montre (l'écran de la v1 est resté dans `src/pages/`, jamais branché).
- **GPS** : l'assistant dit servir « aux calculs d'ensoleillement et aux alertes météo » ;
  aucun des deux n'existe.
- Table `connexions` (liens cuve → planche) déclarée dans le schéma, jamais utilisée.
- **Export JSON** : présent en v1, **absent de la v2**. Aujourd'hui, vider les données du
  navigateur efface le potager sans aucun moyen de le récupérer.

### Défauts constatés au test
| # | Défaut | Effet |
|---|---|---|
| D1 | Pas d'export/import des données | Perte totale possible (voir ci-dessus) |
| D2 | Pression calculée depuis la hauteur de la cuve au-dessus du point le plus bas du terrain, pas depuis le **dénivelé cuve → planche arrosée** | Pression surestimée pour toute planche placée plus haut que le niveau 0 ; la hauteur d'eau dans la cuve est ignorée (une cuve posée au sol du niveau bas affiche 0,000 bar) |
| D3 | Les objets ajoutés (planche, arbre) sont placés à des coordonnées fixes, souvent hors de la zone visible | On croit que l'ajout n'a pas marché |
| D4 | La vue ne se cadre pas sur le terrain au démarrage, le bouton « recentrer » non plus | Terrain coupé à l'écran |
| D5 | Le zoom affiché dans la barre d'outils et dans la barre d'état diffèrent | Information contradictoire |
| D6 | Les niveaux créés par l'assistant n'ont pas de position et ne s'affichent pas sur le plan | Terrasses invisibles |
| D7 | GPS laissé vide → récapitulatif « NaN, NaN » | Saisie non contrôlée |
| D8 | Icônes PWA (`icon-192.png`, `icon-512.png`, `favicon.svg`) référencées mais absentes de `public/` | Installation PWA incomplète |
| D9 | Code mort : `src/pages/` (5 écrans v1), `src/db.js`, `src/App.css`, `src/components/BedPanel.jsx`, `src/components/BedWizard.jsx`, `src/data/plants.js`, dossiers fantômes `src/{components…` | **Corrigé le 06/12/2026**, avant la publication du dépôt |
| D10 | Aucun test automatisé, aucun lint | Rien ne protège des régressions |
| D11 | Interface pensée pour un grand écran (canvas + panneau fixe) | Peu utilisable sur téléphone, au jardin |

## 4. Exigences fonctionnelles

Priorités : **P0** = fondations, avant toute nouvelle fonction ; **P1** = cœur du
potager ; **P2** = extensions. Les exigences marquées *(proposée)* ne viennent ni de la
v1 ni de la v2 : à valider avant d'être planifiées.

### P0 — Fondations
- **F0.1 Sauvegarde** : export de toutes les données en un fichier JSON versionné, et
  import (avec confirmation, remplace ou fusionne). Corrige D1.
- **F0.2 Calcul de pression juste** : pression = dénivelé entre le fond de la cuve et le
  point d'arrosage (altitude du niveau de la planche), × 0,0981 bar par mètre, en
  indiquant la plage cuve vide / cuve pleine. Afficher
  la pression disponible **par planche raccordée**, pas seulement par cuve. Corrige D2.
- **F0.3 Plan utilisable** : cadrage automatique sur le terrain, nouvel objet posé au
  centre de la vue, niveaux de l'assistant positionnés, zoom cohérent. Corrige D3 à D6.
- **F0.4 Saisies contrôlées** : nombres, bornes, champs optionnels vraiment optionnels
  (GPS). Corrige D7.
- **F0.5 PWA complète** : icônes, fonctionnement hors ligne vérifié. Corrige D8.
- **F0.6 Nettoyage** du code mort. Corrige D9. *Fait le 06/12/2026.*

### P1 — Cœur du potager
- **F1.1 Cultures par planche** : affecter une ou plusieurs plantes à une planche pour
  une saison (date de semis/plantation, quantité ou surface).
- **F1.2 Catalogue de plantes** : enrichir la base (familles, périodes de semis,
  plantation, récolte, espacement, besoins en eau). Source de données ouverte à choisir,
  avec respect de sa licence (la v1 citait `bripatch/plant-variety-database`, CC BY 4.0,
  qui impose de créditer — à vérifier avant usage).
- **F1.3 Calendrier cultural** (repris de la v1) : vue annuelle type Gantt
  semis / plantation / récolte, filtrable par planche et par plante. Mois réglables
  selon la région (pas de calendrier figé sur un lieu).
- **F1.4 Associations de plantes** : écran de consultation, et **alerte** quand on
  affecte à une planche (ou à une planche voisine) une plante mal associée.
- **F1.5 Raccordement cuves → planches** : relier une cuve aux planches qu'elle arrose
  (table `connexions`), afficher le débit/pression disponibles et l'autonomie estimée.
- **F1.6 Rotation des cultures** *(proposée)* : historique des familles cultivées par
  planche, alerte si la même famille revient trop tôt.

### P2 — Extensions
- **F2.1 Carte** (reprise de la v1) : placer le terrain sur une carte OpenStreetMap
  (Leaflet) pour renseigner la position GPS et l'orientation. Nécessite le réseau :
  fonction facultative, l'application doit rester complète sans elle.
- **F2.2 Ensoleillement et ombres** (annoncé en v1) : ombre portée des arbres selon la
  saison et l'heure, à partir de la position GPS, de l'orientation et de la hauteur des
  arbres.
- **F2.3 Météo** *(proposée)* : alertes gel / canicule / pluie via une source ouverte
  (ex. Open-Meteo). Réseau requis, désactivée par défaut, rien d'envoyé d'autre que la
  position choisie.
- **F2.4 Usage sur téléphone** : consultation et saisie rapide au jardin (ce qui a été
  semé, récolté, arrosé), sans forcément l'éditeur de plan complet. Corrige D11.

## 5. Exigences non fonctionnelles
- **Hors ligne** : toute fonction P0/P1 marche sans réseau.
- **Confidentialité** : aucune donnée envoyée à un tiers sans action explicite ; aucun
  traqueur, aucune analyse d'audience.
- **Évolution des données** : chaque changement de schéma passe par une migration Dexie
  versionnée ; un fichier exporté avec une ancienne version doit pouvoir être réimporté.
- **Qualité** : tests automatisés (Vitest) au moins sur les calculs (pression, autonomie,
  calendrier, associations) et l'export/import ; lint ; la CI bloque une contribution
  qui casse le build ou les tests.
- **Accessibilité** : navigation au clavier hors canvas, contrastes suffisants, libellés
  sur les boutons-icônes.
- **Licences** : uniquement des dépendances et des données compatibles avec l'AGPL-3.0,
  crédits affichés dans l'application quand la licence l'exige.

## 6. Modèle de données (état actuel)
Base IndexedDB `PotagerManagerV2`, schéma version 1 :

| Table | Rôle | État |
|---|---|---|
| `settings` | Clé/valeur : terrain, assistant terminé, données de départ chargées | utilisée |
| `niveaux` | Terrasses : nom, altitude (cm), position et taille sur le plan | utilisée |
| `planches` | Nom, dimensions, position, état de raccordement à l'eau | utilisée |
| `arbres` | Essence, hauteur, rayon de couronne, position | utilisée |
| `cuves` | Nom, capacité (L), niveau, hauteur du support | utilisée |
| `poulailler` | Occupants (race, nombre, ponte) | utilisée |
| `materielArrosage` | Inventaire du matériel | utilisée |
| `plantes` | Catalogue | utilisée (admin seulement) |
| `associations` | Paires de plantes bonne/mauvaise + raison | chargée, jamais affichée |
| `races` | Races de poules | utilisée |
| `connexions` | Liens source → cible | déclarée, jamais utilisée |

À ajouter pour P1 : `cultures` (planche, plante, saison, dates), et l'utilisation réelle
de `connexions`. Point à corriger : `associations` référence les plantes **par leur nom**
alors que le schéma prévoit des identifiants (`plante1Id`, `plante2Id`).

## 7. Architecture et stack
- React 18 + Vite 5, Dexie.js 4, canvas HTML5 natif, lucide-react, vite-plugin-pwa.
- Déploiement : GitHub Actions → GitHub Pages (adresse en `/potager-manager/`).
- Des versions majeures plus récentes existent (React 19, Vite 8, vite-plugin-pwa 2).
  La montée de version est un **lot à part**, après P0, pour ne pas mélanger correctifs
  et migration.

## 8. Gouvernance open source
- Dépôt public `potager-manager`, licence AGPL-3.0, documentation en français.
- Guide de contribution, modèles d'issues et de pull requests, CI sur chaque pull
  request.
- Les exigences de ce CDC deviennent des issues ; les plus simples sont étiquetées
  `bon premier ticket` pour accueillir de nouveaux contributeurs.

## 9. Feuille de route
| Lot | Contenu | Exigences |
|---|---|---|
| 0 | Dépôt public, licence, guide de contribution, CI | §8 |
| 1 | Fondations | F0.1 à F0.6 |
| 2 | Tests et lint | §5 Qualité |
| 3 | Montée de version de la stack | §7 |
| 4 | Cultures, catalogue, calendrier, associations | F1.1 à F1.4 |
| 5 | Raccordement et autonomie de l'arrosage | F1.5 |
| 6 | Extensions | F1.6, F2.x |

## 10. Décisions et questions ouvertes

### Décisions
- 06/12/2026 : carte OSM et calendrier Gantt de la v1 **réintégrés** au périmètre
  (F1.3, F2.1). Cible : jardiniers francophones. Licence AGPL-3.0. Dépôt public
  `potager-manager`, documentation en français.

### Questions ouvertes
- Seuils de pression minimale par type d'arrosage (goutte-à-goutte, tuyau poreux) :
  les valeurs affichées dans l'écran Arrosage n'ont pas de source. À vérifier sur des
  fiches fabricant avant de s'en servir pour des alertes.
- Source de données pour le catalogue de plantes (F1.2) : laquelle, et sous quelle
  licence ?
- Poulailler : reste-t-il dans le périmètre à long terme, ou devient-il un module
  facultatif ?
- Rotation des cultures (F1.6) et météo (F2.3) : à garder ?
