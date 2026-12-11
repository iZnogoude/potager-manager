# Cahier des charges — Potager Manager

*Première version rédigée le 06/12/2026, à la reprise du projet. Il n'existait pas de CDC
avant : ce document part du README de la v1 (liste des fonctionnalités visées), du code
de la v2 et d'un test de l'application faite le même jour. Il est fait pour évoluer :
chaque décision prise est datée en section 10.*

*Révision du 06/12/2026 (après-midi) : analyse des manques au regard d'une application
qui couvre la création, la gestion et l'entretien d'un potager, appuyée sur une revue de
sources de jardinage (organismes de référence et études). Ajouts validés le même jour,
conception de la fonction climat en section 11.*

*Révision du 06/12/2026 (soir) : montée de version avancée en lot 1 (failles dans les
outils de développement), matériel d'arrosage sourcé auprès des fabricants, chaleur,
sécheresse, plan de rotation et assistant de création d'un potager.*

---

## 1. Vision

Une application libre pour **concevoir et suivre un potager en permaculture** : le plan
du terrain (terrasses, planches, arbres, cuves, poulailler), ce qu'on y cultive et quand,
les bonnes et mauvaises associations de plantes, et le dimensionnement d'un arrosage
gravitaire à partir de cuves de récupération d'eau.

L'application accompagne les trois temps du potager : **créer** (observer le terrain,
placer et construire les planches), **gérer** (quoi cultiver, où, quand, avec quoi) et
**entretenir** (arroser, pailler, protéger, récolter, garder la mémoire des saisons).
Elle s'adresse aussi à des débutants : ses conseils doivent pouvoir être crus sans
vérification, d'où l'exigence de fiabilité de la section 5.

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
(`npm audit --omit=dev`). En revanche, les **outils de développement** en ont (voir
D13).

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
| D8 | Icônes PWA (`icon-192.png`, `icon-512.png`, `favicon.svg`) référencées mais absentes de `public/` | Installation PWA incomplète. **Corrigé le 06/12/2026** |
| D9 | Code mort : `src/pages/` (5 écrans v1), `src/db.js`, `src/App.css`, `src/components/BedPanel.jsx`, `src/components/BedWizard.jsx`, `src/data/plants.js`, dossiers fantômes `src/{components…` | **Corrigé le 06/12/2026**, avant la publication du dépôt |
| D10 | Aucun test automatisé, aucun lint | Rien ne protège des régressions |
| D11 | Interface pensée pour un grand écran (canvas + panneau fixe) | Peu utilisable sur téléphone, au jardin |
| D12 | Seuils de pression affichés sans source (tuyau poreux 0,05 bar, goutte-à-goutte 0,057 bar, aspersion 0,5 bar), incohérents entre l'assistant (0,05) et les écrans (0,057), et **bien en dessous** des minimums publiés par les fabricants (voir F1.11) | L'application annonce « pression suffisante » pour du matériel qui ne fonctionnera pas |
| D13 | `npm audit` (06/12/2026) : 15 paquets vulnérables dans la chaîne de développement, dont `cross-spawn` (critique) et Vite 5 lui-même (haute) ; la correction de Vite passe par Vite 8 | Risque pour les contributeurs qui lancent le serveur de développement ; le code livré n'est pas touché |

## 4. Exigences fonctionnelles

Priorités : **P0** = fondations, avant toute nouvelle fonction ; **P1** = cœur du
potager ; **P2** = extensions. Les exigences ajoutées lors des révisions du 06/12/2026
(F1.6 à F1.13, autonomie de F1.5, F2.3, F2.5 à F2.9) ne viennent ni de la v1 ni de la
v2 ; elles ont été **validées** le même jour (section 10).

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
- **F0.5 PWA complète** : icônes, fonctionnement hors ligne vérifié. Corrige D8. *Fait le 06/12/2026.*
- **F0.6 Nettoyage** du code mort. Corrige D9. *Fait le 06/12/2026.*
- **F0.7 Montée de version de la stack**, avant tout autre lot : Vite 8, plugin React 6,
  vite-plugin-pwa 2, React 19, Dexie 4.4, lucide-react 1.x ; Node 22 dans la CI et le
  déploiement (Vite 8 exige Node 20.19 ou plus). Fait seule, sans changement de
  fonction, vérifiée à la main écran par écran (pas encore de tests). Corrige D13.
- **F0.8 Retrait des seuils de pression sans source** : plus de verdict « suffisant /
  insuffisant » tant que F1.11 n'est pas là ; afficher la pression calculée seule.
  Corrige D12.

### P1 — Cœur du potager
- **F1.1 Cultures par planche** : affecter une ou plusieurs plantes à une planche pour
  une saison (date de semis/plantation, quantité ou surface).
- **F1.2 Catalogue de plantes** : enrichir la base. Champs par plante : famille
  botanique et groupe de rotation ; frileuse ou non ; température de germination
  minimale et optimale ; semis et plantation exprimés **en semaines avant ou après la
  date de dernière gelée** (pas en mois figés) ; espacement, profondeur, durée de levée
  et durée jusqu'à la récolte ; coefficients culturaux (Kc) par stade pour le besoin en
  eau. Chaque valeur porte sa source. Source de données ouverte à choisir, avec respect
  de sa licence (la v1 citait `bripatch/plant-variety-database`, CC BY 4.0, qui impose
  de créditer — à vérifier avant usage). Le mainteneur dispose d'une compilation sourcée
  pour 33 légumes (extensions universitaires, FAO) qui peut servir de jeu de départ.
- **F1.3 Calendrier cultural** (repris de la v1) : vue annuelle type Gantt
  semis / plantation / récolte, filtrable par planche et par plante. Les dates sont
  **calculées** à partir de la date de dernière gelée du terrain (F1.7) et des écarts du
  catalogue ; le jardinier peut les décaler à la main.
- **F1.4 Associations de plantes** : écran de consultation, et **alerte** quand on
  affecte à une planche (ou à une planche voisine) une plante mal associée. Chaque
  association stocke son **mécanisme** (piège, attraction d'auxiliaires, couvre-sol,
  support, fixation d'azote, allélopathie, odeur), son **niveau de preuve** et sa source.
  La plupart des tableaux « bons et mauvais voisins » qui circulent relèvent de la
  tradition (Gertrud Franck, 1980) : une alerte ne doit jamais présenter une tradition
  comme un fait. Les plantes répulsives et compagnes passent par cette même table.
- **F1.5 Raccordement cuves → planches** : relier une cuve aux planches qu'elle arrose
  (table `connexions`), afficher le débit/pression disponibles et l'autonomie estimée.
  L'autonomie se calcule à partir du **besoin en eau** des cultures
  raccordées : besoin = Kc × ET0 × surface (méthode FAO-56), l'ET0 venant du climat du
  terrain (F2.5) ou d'une valeur saisie. Le **remplissage** des cuves s'estime par
  surface de toiture × pluie (1 mm sur 1 m² = 1 L), moins les pertes (coefficient de
  ruissellement : source à trouver). La compatibilité de la pression avec le matériel
  branché relève de F1.11.
- **F1.6 Rotation des cultures** : historique des familles cultivées par
  planche, alerte si la même famille revient trop tôt. Groupes et cycles de 3 ou 4 ans
  recommandés par la RHS ; les engrais verts y ont leur place.
  **Plan de rotation pluriannuel** : le jardinier répartit les groupes sur ses planches
  pour l'année 1, l'application fait tourner le plan sur 3 ou 4 ans, propose les
  intercultures (engrais verts sourcés RHS et SNHF, `src/data/engrais-verts.json`) et
  signale les écarts entre le plan et ce que le journal (F1.10) montre réellement cultivé.
- **F1.7 Date de gel du terrain** : le jardinier saisit sa date de
  dernière gelée de printemps (et de première gelée d'automne), ou la reprend du climat
  du terrain (F2.5). Sans elle, pas de calendrier calculé : l'application la demande
  plutôt que de supposer. Choix du risque accepté : médiane (1 année sur 2 avec une
  gelée plus tardive) ou quintile supérieur (1 sur 5, conseillé pour les plantes
  frileuses, selon la lecture des normales de Météo-France).
- **F1.8 Conception des planches** : type de planche (pleine terre sans
  travail du sol, bac surélevé, lasagne, butte), avec les repères des organismes de
  référence — largeur d'environ 1,2 m pour ne jamais marcher dessus, allées d'environ
  45 cm (RHS) — et le calcul des quantités à prévoir à partir des dimensions : compost
  pour une planche sans travail du sol (10 à 15 cm la première année, ~5 cm ensuite),
  mélange d'un bac surélevé (3 parts de matière organique, 2 de sable, 7 de terre),
  paillis (5 à 7,5 cm). Butte et lasagne présentées comme des méthodes de tradition, non
  démontrées.
- **F1.9 Ravageurs, maladies et auxiliaires** : fiches de reconnaissance et
  de protection sans pesticide (barrières, filets, auxiliaires, plantes qui les
  attirent), reliées aux plantes du catalogue et aux associations. Contenu rédigé pour
  le projet en citant ses sources (Jardiner Autrement / SNHF, etc.), pas copié.
- **F1.10 Journal et tâches** : journal daté par planche (semé, planté,
  récolté avec quantité, arrosé, paillé, traité, observation) qui nourrit la rotation et
  le bilan des récoltes ; liste des tâches à venir calculée depuis le calendrier (semer,
  repiquer, récolter, apport de compost de fin d'hiver).
- **F1.11 Matériel d'arrosage** : catalogue de **types** de matériel (pas
  de marques : impossible à tenir à jour, et pas neutre) — goutte-à-goutte classique,
  goutteurs autorégulants, tuyau poreux, micro-aspersion, oyas, programmateur à
  électrovanne, programmateur à vanne à bille, filtre, régulateur, raccords de cuve —
  chacun avec sa plage de pression publiée et sa source. Le jardinier saisit pour son
  propre matériel la pression minimale et maximale de la fiche du fabricant.
  **Contrôle par planche** : pression disponible cuve vide et cuve pleine (F0.2)
  comparée au minimum du matériel raccordé, avec l'explication en cas d'écart.
  Repères du catalogue (`src/data/materiel.json`), relus sur les fiches le 07/12/2026,
  niveau de preuve « fabricant » :

  | Type (modèle) | Plage annoncée |
  |---|---|
  | Goutte-à-goutte (kit gravitaire DIG GF100) | 0,14 à 1,03 bar |
  | Goutteurs autorégulants (DIG B301 / B302) | 0,69 à 2,76 bar |
  | Tuyau poreux pour la gravité (BluSoak) | 0,14 à 0,55 bar |
  | Tuyau poreux courant (Claber 90350) | 0,5 à 2 bar |
  | Micro-aspersion (DIG 507-1B) | 1,38 à 3,45 bar |
  | Programmateur à électrovanne (Rain Amico D) | 1 à 6 bar |
  | Programmateur à vanne à bille (Rain Simplicita Zero) | 0 à 6 bar |
  | Oyas, filtre, régulateur, raccords de cuve | aucune plage relevée |

  Les repères ne servent jamais au verdict : seules les valeurs saisies comptent.
  Une cuve IBC posée sur une palette fournit de l'ordre de 0,1 bar : sous le minimum de
  la plupart du matériel du commerce. C'est l'information la plus utile de l'écran
  Arrosage. Filtre conseillé en amont du goutte-à-goutte et du tuyau poreux (fabricants).
- **F1.12 Assistant de création d'un potager** : parcours guidé dans
  l'ordre de la conception permacole (Holmgren, principe 7) — observer le terrain
  (soleil, vent, eau, creux de gel), placer zones et secteurs (F2.6), choisir et placer
  les planches (F1.8), puis les plantes. Il comprend :
  - un **diagnostic du sol** (texture, pH, drainage) par des tests simples à faire
    soi-même — méthodes sourcées (FAO, CSU, Clemson, RHS, UC IPM ; voir décision du
    07/12/2026, #23), page « Diagnostic du sol » que l'assistant reprendra ;
  - le **nombre de plants par planche**, calculé depuis les espacements du catalogue ;
  - une **liste de courses** : compost, carton, paillis, bois, matériel d'arrosage
    compatible avec la pression disponible (F1.11).
  L'assistant de démarrage actuel (terrain, cuves, poulailler) en devient une partie.
- **F1.13 Chaleur et sécheresse** : conseils de protection pendant les
  fortes chaleurs (ombrage, paillage, heure d'arrosage), chacun avec son niveau de
  preuve ; déclenchés par les alertes canicule (F2.3) et éclairés par l'historique et
  les projections de chaleur du terrain (F2.5). La tolérance à la chaleur par plante
  est une **lacune** : aucun seuil n'entre dans le catalogue sans source.

### P2 — Extensions
- **F2.1 Carte** (reprise de la v1) : placer le terrain sur une carte OpenStreetMap
  (Leaflet) pour renseigner la position GPS et l'orientation. Nécessite le réseau :
  fonction facultative, l'application doit rester complète sans elle.
- **F2.2 Ensoleillement et ombres** (annoncé en v1) : ombre portée des arbres selon la
  saison et l'heure, à partir de la position GPS, de l'orientation et de la hauteur des
  arbres.
- **F2.3 Météo à venir** : alertes gel / canicule / pluie sur les
  prévisions d'une source ouverte (ex. Open-Meteo). Réseau requis, désactivée par
  défaut, rien d'envoyé d'autre que la position choisie.
- **F2.4 Usage sur téléphone** : consultation et saisie rapide au jardin (ce qui a été
  semé, récolté, arrosé), sans forcément l'éditeur de plan complet. Corrige D11.
- **F2.5 Climat du terrain** : analyse de 30 ans d'historique météo du
  lieu — dates de gelée, pluie, évapotranspiration, température du sol — pour régler le
  calendrier et l'arrosage. Conception détaillée en section 11.
- **F2.6 Zones et secteurs** : sur le plan, noter les secteurs (vent
  dominant, course du soleil, ruissellement, creux de gel) et la zone de chaque élément
  selon sa fréquence de visite — démarche de conception permacole (Mollison, Holmgren) :
  observer avant de placer les planches.
- **F2.7 Grainothèque** : stock de semences (variété, provenance, année,
  quantité) et alerte de péremption. Durées de conservation : table de CSU Extension
  (*Storing Vegetable and Flower Seeds*, reconnu) ; sans durée sourcée, pas d'alerte.
- **F2.8 Restrictions d'eau** : afficher les restrictions sécheresse en
  vigueur pour la commune du terrain (API VigiEau de l'État, par code commune ou
  coordonnées). L'application affiche l'arrêté, elle ne l'interprète pas : savoir si
  l'eau de pluie stockée est concernée dépend de chaque arrêté préfectoral. Réseau
  requis, désactivée par défaut.
- **F2.9 Fruitiers et vivaces** : données pour les arbres déjà placés sur
  le plan, les petits fruits et les aromatiques vivaces (taille, espacement, récolte).
  Sources à trouver.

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
- **Fiabilité des conseils** : chaque donnée de jardinage (date, espacement,
  association, conseil de protection) porte une **source** et un **niveau de preuve** —
  prouvé (études), reconnu (organisme de référence : RHS, FAO, SNHF, extension
  universitaire), tradition (non démontré), mythe (contredit). L'interface affiche ce
  niveau. Une donnée sans source n'entre pas dans le catalogue livré.
- **Contenu ouvert aux non-développeurs** : catalogue, associations et fiches vivent
  dans des fichiers de données séparés du code, pour qu'un jardinier puisse corriger une
  fiche par une simple pull request. Licence de ces données à décider (section 10).
- **Licences** : uniquement des dépendances et des données compatibles avec l'AGPL-3.0,
  crédits affichés dans l'application quand la licence l'exige. L'écran « À propos » les
  réunit ; la CI refuse une dépendance livrée incompatible.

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
| `associations` | Associations sourcées entre groupes de plantes (schéma 3) | utilisée (onglet Associations) |
| `races` | Races de poules | utilisée |
| `connexions` | Liens source → cible | déclarée, jamais utilisée |

À ajouter pour P1 : `cultures` (planche, plante, saison, dates), `journal` (F1.10),
`ravageurs` (F1.9), et l'utilisation réelle de `connexions`. Champs à ajouter :
`planches.type` (F1.8), `associations.mecanisme`, `.niveauPreuve`, `.source` (F1.4),
champs du catalogue (F1.2), `materielArrosage.pressionMin`, `.pressionMax`, `.source`
et lien matériel → planche (F1.11), `planRotation` (F1.6), `sol` (diagnostic, F1.12).
Pour P2 : `climat` (F2.5), `semences` (F2.7).

Schéma 14 (#26) : table `climat` (analyses du climat du terrain : source, position
arrondie, point de grille, période, date du calcul, indicateurs de gelée), indexée par
`source` et `calculeLe`.

Schéma 9 (#19) : table `ravageurs` (fiches ravageurs, maladies et auxiliaires, remplie
depuis `src/data/ravageurs.json`, liée aux plantes).

Schéma 2 (#9) : `plantes` gagne `cle` (identifiant de la fiche du catalogue), `origine`
(`catalogue` ou `jardinier`), `modifie` (fiche corrigée par le jardinier) et `retiree` ;
chaque valeur de jardinage y est un objet portant sa `source`. Les anciennes plantes de
départ qui ont une fiche sourcée sont remplacées sur place (même identifiant).

Schéma 3 (#10) : `associations` désigne les plantes par identifiant — `plantes1Ids`,
`plantes2Ids` (une entrée relie deux groupes, par exemple « les choux » et « le trèfle »)
et `planteIds`, leur réunion indexée pour filtrer par plante — et porte `cle` (entrée du
jeu livré), `origine`, `relation` (favorable, défavorable, culture préalable),
`mecanisme`, `niveau`, `affirmation`, `constat`, `mythe`, `note` et `source`. Les
anciennes associations par nom gardées à la migration deviennent des associations du
jardinier, affichées « non sourcé ».

Schéma 6 (#18) : `planches` gagne `type` et `profondeurCm` (bac), facultatifs.

Schéma 7 (#22) : table `secteurs` (`type` vent, soleil, ruissellement ou gel ; position,
direction, taille) ; planches, niveaux, arbres, cuves et poulailler gagnent `zone` (0 à 5).

Schéma 8 (#35) : table `semences` (`planteId`, `variete`, `provenance`, `annee`,
`quantite`, `unite`). Les durées de conservation vivent dans `src/data/semences.json`.

## 7. Architecture et stack
- Aujourd'hui : React 18 + Vite 5, Dexie.js 4, canvas HTML5 natif, lucide-react 0.460,
  vite-plugin-pwa 0.21. Déploiement : GitHub Actions → GitHub Pages (adresse en
  `/potager-manager/`), Node 20.
- Cible (versions publiées au 06/12/2026) : Vite 8.4, @vitejs/plugin-react 6.3,
  vite-plugin-pwa 2.0 (compatible Vite 8), React 19.3, Dexie 4.4, lucide-react 1.x,
  Node 22.
- La montée de version reste un **lot à part** pour ne pas mélanger correctifs et
  migration, mais passe **en premier** (F0.7) : les outils actuels ont des failles
  (D13), le code est encore petit, et tout le nouveau code s'écrit ainsi directement
  sur la stack finale.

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
| 1 | Montée de version de la stack | F0.7, §7 |
| 2 | Fondations | F0.1 à F0.6, F0.8 |
| 3 | Tests et lint | §5 Qualité |
| 4 | Cultures, catalogue, date de gel, calendrier, associations | F1.1 à F1.4, F1.7 |
| 5 | Journal, rotation et plan de rotation, conception des planches, ravageurs | F1.6, F1.8 à F1.10 |
| 6 | Arrosage : raccordement, autonomie, matériel | F1.5, F1.11 |
| 7 | Assistant de création, chaleur et sécheresse | F1.12, F1.13 |
| 8 | Climat du terrain, restrictions d'eau, puis autres extensions | F2.5, F2.8, F2.x |

## 10. Décisions et questions ouvertes

### Décisions
- 06/12/2026 : carte OSM et calendrier Gantt de la v1 **réintégrés** au périmètre
  (F1.3, F2.1). Cible : jardiniers francophones. Licence AGPL-3.0. Dépôt public
  `potager-manager`, documentation en français.
- 06/12/2026 : montée de version de la stack avancée en **lot 1** (F0.7). Matériel
  d'arrosage décrit par **types** avec plages sourcées, pas par marques (F1.11). Ajout
  au périmètre, à l'état proposé : plan de rotation, assistant de création, chaleur et
  sécheresse, restrictions d'eau, fruitiers et vivaces.
- 06/12/2026 : toutes les exigences ajoutées ce jour (F1.6 à F1.13, autonomie de F1.5,
  F2.3, F2.5 à F2.9) sont **validées** et entrent dans le périmètre. Spec chapeau
  publiée : [issue n°1](https://github.com/iZnogoude/potager-manager/issues/1), à
  découper en tickets par lot.
- 06/12/2026 : format du fichier de sauvegarde (F0.1) arrêté, c'est un contrat :
  `application`, `format` (version de l'enveloppe, 1), `schema` (version de la base
  Dexie), `exporteLe`, `tables` (toutes les tables, lignes avec leur identifiant). Un
  fichier ancien passe par les mêmes migrations que la base ; un fichier plus récent
  est refusé. Fusionner = ajouter le contenu du fichier : objets du jardin copiés avec
  de nouveaux identifiants, plantes, races et associations non recopiées si le nom
  existe, réglages et poulailler locaux gardés.

- 07/12/2026 : catalogue de plantes (F1.2, #9). Jeu de départ de 33 légumes compilé
  depuis des sources de niveau « reconnu » : UNH Extension (calendrier relatif à la
  dernière gelée), CSU Extension GardenNotes #720 (rusticité, espacement, profondeur,
  levée, récolte), Harrington / Oregon State et UC Master Gardener (germination),
  FAO-56 tableau 12 (Kc), GBIF Backbone Taxonomy (familles), RHS (groupes de rotation).
  Ces sources n'étant pas sous licence ouverte, seuls des **faits chiffrés** en sont
  repris, convertis et cités ; `bripatch/plant-variety-database` n'est pas utilisé. Les
  données vivent dans `src/data/plantes.json` et `src/data/sources.json` ; une fiche
  dont une valeur n'a pas de source connue est refusée au chargement ; une valeur que les
  sources ne donnent pas reste vide (lacune affichée, jamais devinée). « Frileuse » suit
  le classement de rusticité de CSU (la page UNH ne classe pas les légumes).
- 07/12/2026 : associations de plantes (F1.4, #10). Jeu de départ dans
  `src/data/associations.json` : études (Hooks 2010, Finch & Collier 2003, Balmer 2013,
  Saldanha 2019, Rim 2020, Conboy 2019, Holden 2012) et trois sœurs (Mt. Pleasant 2006)
  d'abord ; puis, comme **tradition**, la matrice de G. Franck (1980) relue case par case
  dans la fiche de la Ville de Luxembourg (2010), et les fiches Ville de Luxembourg
  *Les plantes comme protection* et FREDON Auvergne. Les colonnes de Franck absentes du
  catalogue (ail, sarriette, aneth, chicorée, menthe, mâche) sont écartées ; « sortes de
  chou » couvre les choux du catalogue sauf le chou-rave, qui a sa colonne. Huit plantes
  compagnes rejoignent le catalogue en fiches minimales (nom et famille, GBIF). Les six
  anciennes associations de départ, sans source, sont supprimées à la migration si elles
  sont restées intactes. L'écran formule toute tradition « Selon la tradition (non
  démontré) : … » et chaque mythe « Mythe : … ».
- 07/12/2026 : date de gel (F1.7, #11). La saisie accepte **deux** dates de dernière
  gelée (médiane « 1 année sur 2 » et quintile « 1 année sur 5 »), dont une seule est
  obligatoire : celle du risque retenu, qui sert aux calculs. La première gelée d'automne
  est facultative. Le climat (F2.5) pourra proposer les valeurs. Gardées dans les réglages
  (clé `gel`), donc dans la sauvegarde ; sans changement de schéma.
- 07/12/2026 : cultures par planche (F1.1) et alerte (F1.4), #12. Table `cultures`
  (schéma 4). Alerte pour les associations défavorables, dans la planche et ses
  **voisines** à la même saison. La distance de voisinage est **réglable par jardin**
  (1 m par défaut, entre bords sur le plan) : c'est un réglage d'affichage, aucune
  source ne donnant de portée d'interaction. Un mythe n'alerte jamais ; une plante
  cultivée ne peut pas être supprimée.
- 07/12/2026 : calendrier (F1.3, #13). Dates calculées depuis la gelée retenue et les
  écarts du catalogue. Une mise en place liée à la température du sol ou au dégel n'est
  **pas** calculée : l'écran le dit et le jardinier saisit sa date. Les dates saisies sur
  la culture priment ; sinon un décalage en jours, gardé sur la culture, s'ajoute au
  calcul et se répercute sur ce qui en découle. Sans culture, le filtre par plante montre
  les repères du catalogue.
- Journal (F1.10, schéma 5, #14) : table `journal` (planche, action, date, plante, quantité
  et unité, note). Une récolte se compte en **kg ou en pièces**, jamais additionnées entre
  elles ; la saison du bilan est l'année de la date notée. Pas de date à venir. Retirer une
  planche **garde** ses entrées : le bilan des récoltes reste juste.
- Tâches à venir (F1.10, #15), en tête de la page Calendrier, sur 2, 4 (défaut) ou
  8 semaines. Une entrée du journal (même planche, même plante, même année) solde **une**
  tâche ; un repiquage noté vaut aussi pour le semis. Compost de fin d'hiver proposé sur
  chaque planche du **1er février au 10 mars** (RHS, *No-dig gardening* : environ 5 cm,
  février - début mars, repère britannique), soldé par l'action « Composté » ajoutée au
  journal.
- Rotation, historique et alerte (F1.6, #16), dans l'onglet « cultures » d'une planche.
  L'historique réunit cultures et journal. Alerte quand la même **famille** ou le même
  **groupe RHS** revient avant la fin du cycle, **3 ans** par défaut ou 4 (Admin ›
  Terrain). Les plantes que la RHS place hors rotation (cucurbitacées, salades, maïs,
  poivron, aubergine) ne déclenchent pas d'alerte et n'en provoquent pas.

- 07/12/2026 : matériel d'arrosage (F1.11, schéma 10, #20). `materielArrosage` gagne
  `plancheIds`, `pressionMinBar`, `pressionMaxBar`, `source`. Nouveau niveau de preuve
  « fabricant » : chiffre annoncé pour un modèle, sans vérification indépendante.
  L'application avertit sous le minimum et au-dessus du maximum saisis. Les repères
  Bosta, FITT et FAO a1336e du 06/12/2026 ne sont pas repris (fiches non relues).

- 07/12/2026 : besoin en eau et autonomie (F1.5, schéma 11, #21). Le jardinier choisit le
  stade de chaque culture (les durées de stade de FAO-56 dépendent du climat : elles ne
  sont pas reprises) ; en croissance et en fin de culture, le Kc donne un intervalle.
  Une culture sans surface prend toute la planche seulement si elle y est seule. Les
  cuves et planches reliées entre elles forment un réseau ; l'autonomie part de cuves
  pleines, sans pluie. La surface de toiture se saisit par cuve ; le remplissage est un
  maximum, pertes non déduites.

- 07/12/2026 : plan de rotation pluriannuel (F1.6, schéma 12, #17), page « Plan de
  rotation ». Table `planRotation` : une ligne par planche (`anneeDebut`, `cycle`,
  `groupeDepart`, `intercultures`). Chaque planche avance d'un groupe par an dans l'ordre
  de la RHS (3 ans : pommes de terre → légumineuses + alliacées + racines → choux ; 4 ans :
  légumineuses → choux → pommes de terre → alliacées + racines). Changer de cycle efface
  les groupes placés. Interculture entre deux années : un engrais vert de la famille des
  choux ou des légumineuses est écarté si le groupe d'avant ou d'après accueille sa
  famille (RHS *Green manures*, SNHF *Comment utiliser les engrais verts au jardin*,
  reconnu) ; les autres familles n'ont pas de règle sourcée. Dates SNHF en priorité,
  sinon RHS marquées « repère britannique ». Écarts : plantes suivies d'un autre groupe
  que celui prévu, d'après cultures et journal ; plantes sans groupe RHS listées à part.

- 07/12/2026 : diagnostic du sol (F1.12, schéma 13, #23), page « Diagnostic du sol ».
  Table `sol` : une ligne par diagnostic daté, `zone` (0 à 5, null = terrain entier) et
  les relevés bruts ; les lectures sont recalculées, jamais stockées. Méthodes (reconnu) :
  test du boudin (FAO GSP P01b, d'après l'USDA-NRCS : ruban ≤ 2,5 cm limon, 2,5 à 5 cm
  limon argileux, > 5 cm argile, puis toucher ; recoupé par CSU GardenNotes #214), test
  du bocal facultatif (CSU #214, Clemson HGIC 1656 : pourcentages seulement, pas de
  classement automatique dans le triangle), pH par kit ou laboratoire lu par les bandes de
  la RHS (6,5 généraliste ; 6 à 6,5 pour un potager selon Québec.ca), test au vinaigre
  (RHS), drainage par un trou de 30 cm (UC IPM : 2,5 à 5 cm/h conseillés, eau restante
  après 24 h = trop lent) et une fosse de 60 cm (RHS : nappe haute, couche imperméable).
  Lien avec F1.8 : l'éditeur de planche reprend le diagnostic de sa zone (sinon du
  terrain entier) ; seule la RHS relie un résultat à un type de planche (couche
  imperméable ou nappe haute → bac surélevé). Aucune dose de chaux ni pH par légume :
  pas de source lue.
- 07/12/2026 : chaleur et sécheresse (F1.13, #25), page « Chaleur et sécheresse », sans
  changement de schéma. Données dans `src/data/chaleur.json`. Conseils (reconnu) :
  arroser tôt le matin, au pied, à fond et moins souvent, pas en pleine chaleur, plante
  fanée arrosée sans attendre (RHS, OSU EM 9556) ; voile d'ombrage 30-40 % sur cadre,
  côté ouest, à partir de 32 °C durables ou prévus (UC Master Gardeners, articles de
  vulgarisation) ; paillis sur sol humide, jamais sur sol sec (RHS) ; ni engrais ni
  taille, semis reportés, récolte tôt (RHS, OSU). Mythe : les gouttes au soleil ne
  brûlent pas une feuille lisse (Egri et al. 2010, lu via le résumé). Tolérance par
  plante : seule la tomate a un seuil (≈ 30 °C, nouaison réduite ; prouvé en serre et
  chambre climatique : AHDB, Zepeda et al. 2026, Pressman et al. 2002) ; poivron,
  courges, concombre : chute des fleurs sans chiffre (OSU) ; les autres plantes restent
  une lacune. Point d'accroche des alertes canicule (F2.3) : `conseilsChaleur({ tmaxC,
  plantes })` dans `src/chaleur.js`.
- 07/12/2026 : assistant de création d'un potager (F1.12, #24), page « Créer mon potager »,
  sans changement de schéma : tout se recalcule depuis les données du jardin. Sept étapes
  (terrain et eau, observer, zones, sol, planches, plantes, liste de courses), chacune
  avec son état lu dans les données et un renvoi vers l'outil qui la fait ; un jardinier
  installé ne refait rien. L'assistant de démarrage en est la première étape et mène à la
  page. **Nombre de plants** : l'espacement de CSU #720 est équidistant, d'où une grille
  carrée ⌊longueur / e⌋ × ⌊largeur / e⌋ sur la planche entière (plante seule), ou
  ⌊surface / e²⌋ pour une surface saisie ; fourchette tirée de l'espacement min et max ;
  sans espacement, « non renseigné ». **Liste de courses** : compost de création,
  mélange de bac et paillis repris de F1.8 (apport annuel exclu) ; carton = surface des
  planches sans travail du sol et bois = périmètre × profondeur des bacs, **géométrie
  seule** (aucune source lue pour un recouvrement, une épaisseur ou une essence) ; butte,
  lasagne et planches sans type listées sans quantité. **Matériel d'arrosage** : par
  dérogation à « les repères ne servent jamais au verdict », le matériel **à acheter**
  est classé d'après la plage du modèle repère de chaque type (fonctionne cuve presque
  vide, seulement cuve assez pleine, insuffisant, au-dessus du maximum, sans plage),
  pression d'une planche = cuve vide la plus faible et cuve pleine la plus forte de ses
  cuves ; chaque ligne renvoie à la fiche du modèle acheté, et le contrôle du matériel du
  jardinier reste celui de F1.11.
- 07/12/2026 : climat du terrain, gelées par Open-Meteo (F2.5, #26), page « Climat du
  terrain ». **Schéma 14** : table `climat` (une ligne par analyse : source, position
  arrondie, point de grille, période, date du calcul, indicateurs ; jamais les données
  brutes), incluse dans l'export. Fonction désactivée par défaut (réglage
  `climatActive`), écran d'information avant envoi, une requête vers
  `archive-api.open-meteo.com` (destination `climat-open-meteo` active, crédit CC BY 4.0
  près des résultats et dans « À propos »). Module `src/climat/` à entrée publique unique
  (`index.js`), accès réseau injecté. **Méthode des gelées** (validée par le
  mainteneur) : gel = Tmin ≤ 0 °C, saison du 1er juillet au 30 juin, dates comparées en
  jour/mois avec le 29 février compté comme le 28 ; médiane = moyenne des deux dates du
  milieu arrondie vers la date prudente (plus tard au printemps, plus tôt en automne) ;
  « 1 année sur 5 » = rang ⌈n/5⌉ depuis les plus tardives (printemps) ou les plus
  précoces (automne) ; pas de médiane ni de quintile avec 15 années de gel ou moins ;
  saison incomplète écartée ; saison sans gel = jours strictement entre la dernière gelée
  et la première de la saison suivante, médiane arrondie vers le bas ; jours de gel par
  an = moyenne. Période par défaut : les 30 dernières saisons complètes (une saison
  finie le 30 juin n'est prise qu'à partir du 1er août). La date proposée reprend
  médiane et « 1 année sur 5 » de la dernière gelée et la médiane de la première gelée
  d'automne dans la date de gel du terrain (F1.7), risque déjà choisi gardé ; le
  jardinier la corrige ensuite. **Correction des références de §11** : le test du
  06/12/2026 comptait les jours depuis le 1er janvier, ce qui décalait d'un jour les
  dates des années bissextiles (la gelée la plus tardive Open-Meteo est le 28/04/2016,
  pas le 29/04) ; références recalculées ci-dessous.
- 07/12/2026 : climat du terrain, station Météo-France (F2.5, #27), source au choix sur
  la page « Climat du terrain » (Open-Meteo reste la source par défaut), sans changement
  de schéma (l'analyse va dans la table `climat`, avec la station retenue). Le jardinier
  choisit le **département** : c'est la seule information envoyée (listage des fichiers
  du département sur `meteofrance.s3.sbg.io.cloud.ovh.net`, puis téléchargement des
  fichiers qui couvrent la période, trouvés d'après leurs noms, rien de codé en dur).
  Fichiers CSV compressés lus en flux, décompression native du navigateur. La station
  retenue est la plus proche du terrain (distance de haversine, calculée sur l'appareil)
  dont la série de températures minimales est **complète** sur la période : aucun jour
  manquant, une valeur au code qualité 2 (« douteuse ») comptant comme manquante ; les
  stations plus proches écartées sont nommées. L'écran affiche la distance et l'écart
  d'altitude avec le terrain (sinon « altitude du terrain non renseignée ») et le crédit
  « Météo-France, Licence Ouverte 2.0 ». Liste des départements : codes publiés par
  Météo-France (la Corse y porte le code 20), noms de l'API Découpage administratif
  (geo.api.gouv.fr) ; les codes 975, 984 à 988 et 99, absents de cette API, ne sont pas
  proposés faute de nom sourcé. Contrôle sur l'extrait enregistré : Trappes 1995-2024,
  médiane 07/04, 1 année sur 5 au 17/04, extrême 07/05, 30 années de gel.
- **2026-12-11 — Climat 3 : eau, sol, chaleur, tendance (F2.5, #28)** : méthodes validées
  par le mainteneur. Pluie et ET0 : total de chaque mois complet (un jour manquant écarte
  ce mois-là), médiane des années, différence calculée sur les valeurs affichées (au
  dixième de mm). Sol (Open-Meteo seulement, couche 0-7 cm, moyenne du jour) : premier
  jour entre le 1er janvier et le 30 juin où la **moyenne des 7 derniers jours** atteint la
  température, moyenne des années, arrondie au jour suivant ; les années où elle est déjà
  atteinte au 1er janvier ou jamais avant le 30 juin sont comptées à part ; seuils lus dans
  la fiche de chaque plante (minimum de germination, bas de la plage optimale). Jours
  chauds : Tmax ≥ 30 °C et ≥ 35 °C, moyenne par saison complète. Tendance : saisons
  coupées **moitié / moitié** (15/15 sur 30 ans, 10/10 sur 20, 5/5 sur 10) ; les gelées y
  sont comparées par leur **date moyenne** (une médiane exige plus de 15 années de gel).
  Période de 10 ou 20 ans au choix, avec l'avertissement de §11. Besoin en eau (F1.5) :
  bouton « Reprendre du climat du terrain » pour un mois choisi (mois en cours par
  défaut) : ET0 = médiane du mois ÷ nombre de jours, pluie = médiane du mois ; le
  jardinier corrige ensuite. Météo-France ne fournit ni ET0 ni température du sol : seule
  la pluie est reprise. Contrôle sur la réponse enregistrée (Trappes arrondi, 1994-2024) :
  avril, pluie 50,5 mm, ET0 73,3 mm ; sol à 10 °C le 2 avril en moyenne ; 5,2 jours par
  an à 30 °C ou plus (9,7 à la station de Trappes : la grille lisse les extrêmes).

- **2026-12-11 — Climat 4 : projections (F2.5, #29)** : découpage par commune vérifié, seuil
  de 35 °C dans l'Hexagone. Le jardinier cherche sa commune par son nom (aucune coordonnée
  envoyée) ; l'API tabulaire de data.gouv.fr évite de télécharger le fichier de toutes les
  communes. Gardées sur l'appareil (réglage `climatProjections`, inclus dans l'export), sans
  changement de schéma. Le producteur signale l'indicateur « en cours de revue » : l'écran
  le dit.

- **2026-12-11 — Météo à venir (F2.3, #30)** : page « Météo à venir », désactivée par défaut,
  prévisions Open-Meteo à 7 jours demandées à l'ouverture de la page une fois activée. Alertes :
  gel (Tmin ≤ 0 °C), chaleur (Tmax ≥ 32 °C, seuil d'ombrage UC Master Gardeners, choisi par le
  mainteneur ; ce n'est pas la définition officielle de la canicule), fortes pluies (≥ 20 mm
  par jour, Météo-France Climadiag, métropole). Les alertes de chaleur renvoient aux conseils
  chaleur et sécheresse. Dernière prévision gardée sur l'appareil, sans changement de schéma.

- **2026-12-11 — Restrictions d'eau (F2.8, #31)** : section de la page « Arrosage », désactivée
  par défaut. Commune choisie par son nom (même recherche que les projections), seul son code
  part vers VigiEau (profil particulier). Si la commune a plusieurs zones, la position du
  terrain n'est envoyée qu'à la demande. Niveau, zone, arrêté, arrêté-cadre et mesures affichés
  tels que publiés, sans interprétation ; l'écran dit qu'il ne juge pas le cas de l'eau de pluie.

- **2026-12-11 — Carte (F2.1, #32)** : dans Administration › Terrain, case « Afficher la carte
  OpenStreetMap », décochée par défaut (Leaflet 1.9.4, BSD-2-Clause, chargé seulement quand la
  carte est affichée). Un clic ou le déplacement du repère remplit latitude et longitude (au
  micro-degré) ; elles sont enregistrées avec le bouton « Enregistrer », comme la saisie
  manuelle, qui reste le moyen de placer le terrain au clavier. Orientation : un trait rouge
  montre le cap du haut du plan (360° − angle Nord) ; l'angle se règle avec le curseur
  existant. Tuiles `tile.openstreetmap.org` seulement, jamais préchargées ni gardées hors ligne
  (interdit par la politique d'usage des tuiles), attribution « © OpenStreetMap contributors »
  avec lien vers la licence (ODbL).

- **2026-12-11 — Usage sur téléphone (F2.4, D11, #34)** : page « Au jardin », sans passer par
  le plan : une planche (la dernière utilisée est retenue), une action en gros boutons (les huit
  du journal), une plante, la quantité pour une récolte, Noter ; les huit dernières notes sont
  consultables dessous. Mêmes règles de saisie que l'onglet journal d'une planche. Sur un écran
  de 640 px de large au plus, l'application s'ouvre sur cette page au lieu du plan ; la barre
  de pages défile au lieu de déborder. Entièrement locale : marche hors ligne, aucun envoi.
  Le plan lui-même reste conçu pour un grand écran (consultation seulement sur téléphone).

### Questions ouvertes
- Poulailler : reste-t-il dans le périmètre à long terme, ou devient-il un module
  facultatif ?
- Licence des **données** de jardinage (catalogue, associations, fiches) : la même
  AGPL-3.0 que le code, ou une licence de données (CC BY-SA 4.0, ODbL) plus facile à
  réutiliser ?
- Climat (F2.5) : Open-Meteo n'est gratuit que pour un usage non commercial ; un
  service dérivé commercial devrait prendre un abonnement. Acceptable, ou faut-il
  Météo-France par défaut ?
- Contenus encore sans source sûre : épaisseurs d'une lasagne, résistance au gel des
  plants, **tolérance à la chaleur des plantes autres que la tomate**, effets chiffrés de l'ombrage et du paillis, dates françaises des engrais verts légumineux, doses de chaux et
  pH préféré par légume, efficacité des oyas, coefficient de ruissellement d'une toiture, durées de germination des graines, fiches ail,
  échalote, fève, mâche, fraisier, aromatiques, fruitiers et vivaces.

## 11. Conception : climat du terrain (F2.5)

### Ce que ça apporte
La date de dernière gelée commande tout le calendrier (F1.3), et le couple pluie /
évapotranspiration commande l'arrosage (F1.5). Aujourd'hui, le jardinier doit les
connaître ; avec 30 ans d'historique, l'application peut les estimer pour son lieu.

### Sources (testées le 06/12/2026)
| | Open-Meteo, API historique | Météo-France, données quotidiennes |
|---|---|---|
| Nature | Réanalyse ERA5 / ERA5-Land (Copernicus) : une grille de ~9 à 25 km, depuis 1940 | Mesures de stations, contrôlées |
| Licence | CC BY 4.0, gratuit **sans clé pour un usage non commercial** | Licence Ouverte 2.0 (data.gouv.fr) |
| Accès depuis le navigateur | Oui (CORS ouvert) ; 30 ans × 5 variables = une requête, ~400 Ko, ~3 s | Oui (CORS ouvert) ; un fichier par département et par période, ~4 Mo compressé pour 1950-2024 |
| Variables utiles | Tmin, Tmax, pluie, ET0 FAO, température du sol 0-7 cm | Tmin, Tmax, pluie (pas d'ET0 dans ce fichier) |
| Limite | Lisse les extrêmes et les microclimats | Station parfois loin ou à une autre altitude que le jardin |

**Test de cohérence** (années 1995-2024, gel = Tmin ≤ 0 °C, dernière gelée entre le
1er janvier et le 30 juin ; dates recalculées le 07/12/2026 avec la méthode de §10, sans
décalage des années bissextiles) :

| Lieu | Médiane | 1 année sur 5 plus tard que | Plus tardive |
|---|---|---|---|
| Trappes (78), station rurale, 167 m | 07/04 | 17/04 | 07/05 |
| Même point arrondi à 0,1° (48,8 / 2,0), Open-Meteo, modèle par défaut | 09/04 | 17/04 | 28/04 |
| Même point non arrondi, Open-Meteo (3 modèles, test du 06/12/2026) | 09 à 11/04 | 18 à 20/04 | 29/04 |
| Paris-Montsouris, station en ville | 22/02 | 14/03 | 08/04 |
| Cellule Open-Meteo du nord-est parisien | 01/04 | 16/04 | 29/04 |

Lecture : en terrain dégagé, la réanalyse tombe à 2-4 jours de la station sur la
médiane et le quintile, mais **manque les gelées extrêmes** (28/04 au lieu du 07/05).
Les lignes du 06/12/2026 (Paris, 3 modèles) n'ont pas été recalculées : elles gardent le
décalage d'un jour possible sur les années bissextiles.
En ville, l'îlot de chaleur avance la dernière gelée de plus de 5 semaines : la grille
ne le voit pas. Un fond de vallée ferait l'inverse. D'où les règles ci-dessous.

### Fonctionnement
1. **Facultatif et explicite** : désactivé par défaut. Le jardinier lance l'analyse ;
   l'écran dit ce qui part sur le réseau (des coordonnées, arrondies à 0,1°, soit
   ~10 km — la grille ne va pas plus fin) et vers qui.
2. **Source au choix** : Open-Meteo par défaut (simple, ET0 et sol inclus) ; option
   « station Météo-France la plus proche », qui affiche sa distance et son écart
   d'altitude avec le terrain.
3. **Période** : 30 dernières années complètes par défaut (la durée des normales
   climatiques). 10 ou 20 ans en option pour voir la **tendance récente**, avec un
   avertissement : sur peu d'années, une seule saison atypique pèse lourd, et Météo-France
   ne calcule pas de médiane de gelée sur moins de 16 années de gel.
4. **Indicateurs calculés** :
   - dernière gelée de printemps et première gelée d'automne : médiane, quintile,
     extrême observé, nombre d'années avec gel ; durée de la saison sans gel ;
   - nombre de jours de gel par an ;
   - pluie et ET0 par mois (médiane), et leur différence : le déficit à couvrir par
     l'arrosage et ce que les toitures peuvent remplir ;
   - date moyenne où le sol atteint les températures de germination du catalogue
     (Open-Meteo seulement ; méthode en section 10, décision du 2026-12-11) ;
   - nombre de jours chauds par an (Tmax ≥ 30 °C et ≥ 35 °C) ;
   - comparaison des 15 premières et 15 dernières années (décalage des gelées, hausse
     des jours chauds) ;
   - en option, **projections** du « nombre annuel de jours très chauds » (Météo-France,
     Climadiag Commune, data.gouv.fr, Licence Ouverte) : par commune, 35 °C ou plus dans
     l'Hexagone (seuil différent outre-mer), référence 1976-2005 puis horizons 2030, 2050
     et 2100 (TRACC). Affichées à part, avec leurs fourchettes (basse, médiane, haute),
     jamais mêlées à l'historique.
5. **Hors ligne ensuite** : seuls les indicateurs sont gardés (table `climat` : source,
   coordonnées arrondies, période, date du calcul, résultats), inclus dans l'export
   JSON. Les données brutes ne sont pas conservées. Recalcul à la demande.
6. **Le jardinier garde la main** : l'application propose une date de dernière gelée
   (F1.7) ; il la corrige s'il est en ville, en creux ou sur un coteau. Le résultat est
   affiché comme une **estimation régionale**, jamais comme la vérité du jardin.
7. **Attribution** affichée près des résultats (« Données météo : Open-Meteo.com,
   ERA5 / Copernicus » ou « Météo-France, Licence Ouverte »).

### Hors périmètre
Prévisions (c'est F2.3), calcul de projections par l'application elle-même (on
reprend celles de Météo-France), données à l'heure.
