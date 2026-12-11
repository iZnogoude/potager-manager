# Réponses enregistrées pour les tests du module climat

Les tests rejouent de vraies réponses, sans réseau.

## `open-meteo-48.8-2.0-1994-2024.json`

- Requête, enregistrée le 2026-12-11 (#28), telle que l'application l'envoie :
  `https://archive-api.open-meteo.com/v1/archive?latitude=48.8&longitude=2&start_date=1994-07-01&end_date=2024-06-30&daily=temperature_2m_min%2Ctemperature_2m_max%2Cprecipitation_sum%2Cet0_fao_evapotranspiration%2Csoil_temperature_0_to_7cm_mean&timezone=auto`
- Remplace l'enregistrement du 2026-12-07, qui ne demandait que `temperature_2m_min` ;
  les températures minimales des deux réponses sont identiques.
- Point : coordonnées de la station Météo-France de Trappes (78), arrondies à 0,1°, comme
  le fait l'application. C'est le point de référence du CDC §11.
- Réponse non modifiée.
- Données : Open-Meteo.com (https://open-meteo.com/), réanalyse ERA5 / Copernicus,
  licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).

## `meteo-france-liste-Q_78.xml`

- Listage des fichiers quotidiens des Yvelines, enregistré le 2026-12-07, tel que
  l'application le demande :
  `https://meteofrance.s3.sbg.io.cloud.ovh.net/?list-type=2&prefix=data/synchro_ftp/BASE/QUOT/Q_78_`
- Réponse non modifiée.

## `meteo-france-Q_78-extrait.csv.gz`

- Extrait de `Q_78_previous-1950-2024_RR-T-Vent.csv.gz`, téléchargé le 2026-12-07 depuis
  le jeu « Données climatologiques de base - quotidiennes »
  (https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes).
- Lignes recopiées sans modification : la ligne d'en-tête, Trappes (78621001) du
  1994-07-01 au 2024-06-30 (référence du CDC §11), et trois autres stations du
  2018-07-01 au 2024-06-30 pour le choix de la station : Versailles-INRAE (78646002, un
  jour sans température minimale), Toussus-le-Noble (78620001, complète) et Le Perray
  (78486002, incomplète). Recompressé en gzip.
- Données : Météo-France, Licence Ouverte 2.0
  (https://www.data.gouv.fr/pages/legal/licences/etalab-2-0).
