// Projections de jours très chauds : Météo-France, Climadiag Commune, publiées par Ecolab
// sur data.gouv.fr (Licence Ouverte). Interrogées par commune avec l'API tabulaire, ce qui
// évite de télécharger le fichier de toutes les communes (~6 Mo).
// Jeu lu le 2026-12-11 : https://www.data.gouv.fr/datasets/nombre-annuel-de-jours-tres-chauds
// Valeur = nombre de jours par an ; 35 °C ou plus dans l'Hexagone, seuil différent outre-mer.
// La ligne datée de 2005 est la référence (1976-2005 dans l'Hexagone), sans fourchette ;
// 2030, 2050 et 2100 sont les horizons de la TRACC (médiane, borne basse, borne haute).
// Module interne : passer par index.js.

export const HOTE = 'tabular-api.data.gouv.fr'
const RESSOURCE = 'cb689d5a-2cb5-4bf7-9585-825f77534da8'
const ANNEE_REFERENCE = 2005

export const ATTRIBUTION = {
  texte: 'Projections : Météo-France, Climadiag Commune (jeu « Nombre annuel de jours très chauds », data.gouv.fr)',
  url: 'https://www.data.gouv.fr/datasets/nombre-annuel-de-jours-tres-chauds',
  licence: 'Licence Ouverte 2.0',
  licenceUrl: 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0',
}

const adresse = filtres => `https://${HOTE}/api/resources/${RESSOURCE}/data/?${new URLSearchParams({ ...filtres, page_size: '20' })}`

export const urlRechercheCommune = nom =>
  adresse({ libelle_commune__contains: nom, date_mesure__exact: `${ANNEE_REFERENCE}-01-01` })

export const urlProjections = code => adresse({ geocode_commune__exact: code })

function lignes(reponse) {
  if (!Array.isArray(reponse?.data)) throw new Error('data.gouv.fr a envoyé une réponse inattendue.')
  return reponse.data
}

export const lireCommunes = reponse =>
  lignes(reponse).map(l => ({ code: l.geocode_commune, nom: l.libelle_commune }))

const nombre = v => (v === null || v === undefined || v === '' ? null : Number(v))

export function lireProjectionsCommune(reponse) {
  const parAnnee = new Map(lignes(reponse).map(l => [Number(String(l.date_mesure).slice(0, 4)), l]))
  const horizons = [...parAnnee.keys()].filter(a => a !== ANNEE_REFERENCE).sort((a, b) => a - b).map(annee => {
    const l = parAnnee.get(annee)
    return { annee, basse: nombre(l.scenario_bas), mediane: nombre(l.valeur), haute: nombre(l.scenario_haut) }
  })
  if (!horizons.length) throw new Error('Pas de projection publiée pour cette commune.')
  return { reference: nombre(parAnnee.get(ANNEE_REFERENCE)?.valeur), horizons }
}
