# Réseau et confidentialité

Potager Manager **n'envoie aucune donnée sans action explicite du jardinier** : pas de
traqueur, pas de mesure d'audience, pas de rapport d'erreurs, pas de police ni d'image
chargée depuis un tiers (CDC §5 Confidentialité). Ouvrir l'application et s'en servir
sans activer de fonction réseau ne produit **aucune requête** : c'est testé à chaque
contribution.

## Ce qui garantit cela

| Garde-fou | Où | Ce qu'il fait |
|---|---|---|
| Politique de sécurité du contenu (CSP) | `<meta>` dans le `index.html` du build, produite par `scripts/csp.mjs` | Le navigateur refuse toute connexion, tout script, toute image, toute police hors de l'application, sauf les destinations « actif » ci-dessous. |
| Liste des destinations | `src/data/destinations-reseau.json` | Source unique : la CSP et ce document en dérivent. |
| Test « zéro requête » | `src/confidentialite.test.jsx` | Parcourt l'assistant et l'usage courant avec `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` et les ressources dynamiques surveillés : la moindre requête fait échouer. |
| Contrôle du build | `scripts/verifier-confidentialite.mjs` (étape CI après le build) | Échoue si le build contient une adresse externe non déclarée, un nom de service de mesure d'audience ou de suivi, une CSP qui ne colle pas à la liste, ou si une dépendance de ce genre apparaît dans `package-lock.json`. |

Limite : une CSP posée par `<meta>` (GitHub Pages ne permet pas d'en-têtes HTTP) ne peut
pas imposer `frame-ancestors` ; sans effet ici, l'application n'ayant rien à protéger du
cadrage.

## Destinations réseau possibles

Six sont actives : pour la carte, les tuiles OpenStreetMap ; pour le climat du terrain, l'historique Open-Meteo, les fichiers
quotidiens de Météo-France et les projections Climadiag ; pour la météo à venir, les
prévisions Open-Meteo. Sans elles, l'application reste complète et entièrement hors
ligne. Chaque fonction ci-dessous est
**facultative, désactivée par défaut**, et dit à l'écran ce qui part et vers qui avant
d'agir.

| Identifiant | Fonction (CDC) | Service | Ce qui est envoyé | Statut |
|---|---|---|---|---|
| `carte-osm` | Carte (F2.1) | OpenStreetMap, tuiles de carte, `https://tile.openstreetmap.org` (`img-src`) | Les tuiles de la zone regardée, tant que la carte est affichée (rien de préchargé, pas d'usage hors ligne), plus l'adresse IP et l'agent navigateur comme pour toute image web | **actif** |
| `climat-open-meteo` | Climat du terrain (F2.5) | Open-Meteo, API historique, `https://archive-api.open-meteo.com` | Les coordonnées du terrain arrondies à 0,1° (environ 10 km) et la période demandée, plus l'adresse IP et l'agent navigateur comme pour toute requête web ; une requête par analyse lancée par le jardinier | **actif** |
| `meteo-open-meteo` | Météo à venir (F2.3) | Open-Meteo, API de prévisions, `https://api.open-meteo.com` | Les coordonnées du terrain arrondies à 0,1° (environ 10 km), plus l'adresse IP et l'agent navigateur ; une requête à chaque ouverture de la page et à chaque actualisation | **actif** |
| `climat-meteo-france` | Climat du terrain, station Météo-France (F2.5) | Météo-France, fichiers publiés sur data.gouv.fr, `https://meteofrance.s3.sbg.io.cloud.ovh.net` | Le numéro du département choisi (listage de ses fichiers, puis fichiers de la période, plusieurs mégaoctets), plus l'adresse IP et l'agent navigateur ; aucune coordonnée, la station la plus proche est choisie sur l'appareil | **actif** |
| `projections-climadiag` | Projections de jours très chauds (F2.5) | data.gouv.fr, API tabulaire, `https://tabular-api.data.gouv.fr` | Le nom de commune saisi, puis le code de la commune choisie, plus l'adresse IP et l'agent navigateur ; aucune coordonnée | **actif** |
| `restrictions-eau` | Restrictions d'eau (F2.8) | VigiEau (État), `https://api.vigieau.gouv.fr` | Le code de la commune choisie ; les coordonnées du terrain (au millième de degré) seulement à la demande, quand la commune a plusieurs zones ; le nom saisi va à `tabular-api.data.gouv.fr` ; plus l'adresse IP et l'agent navigateur | **actif** |

« Actif » : l'hôte est ouvert dans la CSP, et seulement lui. La fonction reste désactivée
tant que le jardinier ne l'a pas autorisée à l'écran (« Climat du terrain », « Météo à venir », « Arrosage » ou, dans Administration › Terrain, « Carte »). Open-Meteo
(licence CC BY 4.0), Météo-France (Licence Ouverte 2.0) et OpenStreetMap (ODbL) exigent un crédit : il est
affiché près des résultats et dans « À propos ».

« Prévu » : la fonction n'existe pas encore, son nom d'hôte exact n'est pas fixé et la
CSP ne l'ouvre pas. Il sera relevé dans la documentation officielle du service par la
contribution qui ajoute la fonction.

## Hors liste, mais bon à savoir

- **Position GPS** : le bouton « Détecter ma position » appelle la géolocalisation du
  navigateur. Le résultat reste dans l'application ; la façon dont le navigateur trouve la
  position (satellite, Wi-Fi, service du fabricant) ne dépend pas de nous.
- **Mises à jour de l'application** : le service worker recharge les fichiers de
  l'application depuis son propre site (GitHub Pages), pas depuis un tiers.
- **Police Inter** : fournie avec l'application (licence SIL OFL 1.1), aucune requête vers
  un service de polices.
- **Liens vers les sources** : les fiches de plantes et l'écran « À propos »
  citent leurs sources (extensions universitaires, FAO, GBIF, RHS) avec leur adresse. Ce
  sont de simples liens : rien n'est chargé tant que le jardinier ne clique pas, et le
  lien s'ouvre sans transmettre la page d'origine (`rel="noopener noreferrer"`). Le
  contrôle du build admet ces adresses (lues dans `src/data/sources.json`) dans le
  JavaScript seulement, jamais comme ressource du HTML ou du CSS. Même règle pour le lien
  de crédit, de licence et de documentation d'une destination
  (`credit`, `documentation` dans `destinations-reseau.json`).
- **Hébergement** : GitHub Pages voit, comme tout hébergeur, l'adresse IP de qui charge
  l'application. Aucune donnée du jardin n'est concernée : elles restent dans le navigateur.

## Ajouter une destination réseau

1. La fonction doit être facultative, désactivée par défaut, et dire à l'écran ce qui part
   et vers qui (CDC §5).
2. Dans `src/data/destinations-reseau.json` : renseigner l'hôte exact (`https://…`, sans
   joker ni chemin) relevé dans la documentation officielle du service, la directive
   (`connect-src` pour les appels, `img-src` pour des images), et passer `statut` à `actif`.
3. Mettre à jour le tableau ci-dessus (un test vérifie que chaque identifiant y figure).
4. `npm test` et `npm run build && npm run verifier:confidentialite` doivent passer ; la
   CSP du build s'ouvre toute seule pour cet hôte, et pour lui seul.
