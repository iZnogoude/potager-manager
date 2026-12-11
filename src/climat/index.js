// Climat du terrain (CDC F2.5, §11) : entrée publique unique du module. Les écrans
// n'importent que ce fichier ; l'accès au réseau est injecté (`telecharger`, même
// contrat que `fetch` : adresse → Response), ce qui permet de tester sur des réponses
// enregistrées et garantit qu'aucun envoi ne part sans action du jardinier.
// Deux sources : Open-Meteo (par défaut) et la station Météo-France la plus proche.
//
// Ce qui est gardé (table `climat`) : les indicateurs seulement, jamais les données
// brutes. Fonction réseau facultative, désactivée par défaut (réglage `climatActive`).
import { db, getSetting, setSetting } from '../db/database.js'
import { indicateursGel } from './gelees.js'
import { indicateursEau, indicateursSol, indicateursChaleur, comparaisonMoities, eauDuMois } from './indicateurs.js'
import { HOTE, ATTRIBUTION, urlOpenMeteo, lireReponseOpenMeteo } from './openMeteo.js'
import * as mf from './meteoFrance.js'
import * as proj from './projections.js'
import DEPARTEMENTS from '../data/departements-meteo-france.json'

export { ANNEES_GEL_MIN } from './gelees.js'
export const ATTRIBUTION_OPEN_METEO = ATTRIBUTION
export const ATTRIBUTIONS = { 'open-meteo': ATTRIBUTION, 'meteo-france': mf.ATTRIBUTION }
export const DEPARTEMENTS_METEO_FRANCE = DEPARTEMENTS.departements
export const ANNEES_PAR_DEFAUT = 30
/** Périodes proposées : 30 ans (normales climatiques), 20 ou 10 pour la tendance récente. */
export const ANNEES_POSSIBLES = [30, 20, 10]

const nombre = v => (v === '' || v === null || v === undefined ? NaN : Number(v))
const arrondi01 = v => Math.round(v * 10) / 10 + 0 // + 0 : pas de « -0 »

/** Position du terrain arrondie à 0,1° (~10 km, la grille ne va pas plus fin), ou null. */
export function arrondirPosition(position) {
  const lat = nombre(position?.lat)
  const lon = nombre(position?.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat: arrondi01(lat), lon: arrondi01(lon) }
}

/**
 * Les `annees` dernières saisons juillet-juin complètes. Une saison qui finit le 30 juin
 * n'est prise qu'à partir du 1er août, le temps que ses données soient publiées.
 */
export function periodeParDefaut(maintenant = new Date(), annees = ANNEES_PAR_DEFAUT) {
  const a = maintenant.getFullYear()
  const fin = maintenant.getMonth() >= 7 ? a : a - 1
  return { debut: `${fin - annees}-07-01`, fin: `${fin}-06-30`, saisons: annees }
}

/** Ce qui part sur le réseau, pour l'écran d'information : hôte et adresse exacte. */
export function requeteOpenMeteo(positionArrondie, periode) {
  return { hote: HOTE, url: urlOpenMeteo(positionArrondie, periode) }
}

/** Ce qui part pour la source Météo-France : le numéro du département, rien d'autre. */
export function requeteMeteoFrance(departement) {
  return { hote: mf.HOTE, url: mf.urlListe(departement) }
}

async function obtenir(telecharger, url) {
  const r = await telecharger(url)
  if (!r.ok) {
    const corps = await r.json().catch(() => null)
    if (corps?.error) return corps // message d'erreur d'Open-Meteo, lu plus loin
    throw new Error(`Le service a répondu ${r.status}.`)
  }
  return r
}

async function analyserOpenMeteo({ arrondie, periode, telecharger }) {
  const reponse = await obtenir(telecharger, requeteOpenMeteo(arrondie, periode).url)
  const { cellule, jours } = lireReponseOpenMeteo(reponse.error ? reponse : await reponse.json())
  return { cellule, ...indicateurs(jours) }
}

/** Tous les indicateurs gardés d'une série quotidienne (les données brutes ne le sont pas). */
const indicateurs = jours => ({
  gel: indicateursGel(jours),
  eau: indicateursEau(jours),
  sol: indicateursSol(jours),
  chaleur: indicateursChaleur(jours),
  comparaison: comparaisonMoities(jours),
})

async function analyserMeteoFrance({ position, altitude, departement, periode, telecharger }) {
  if (!DEPARTEMENTS.departements.some(d => d.code === departement)) throw new Error('Choisir le département de la station.')
  const liste = await (await obtenir(telecharger, mf.urlListe(departement))).text()
  const flux = []
  for (const url of mf.fichiersDeLaPeriode(liste, departement, periode)) flux.push((await obtenir(telecharger, url)).body)
  const choix = mf.stationLaPlusProche(await mf.lireStations(flux, periode), position)
  if (!choix) throw new Error(`aucune station du département ${departement} n'a de série complète sur la période.`)
  const { station } = choix
  const alt = Number(altitude)
  return {
    departement,
    station: {
      num: station.num, nom: station.nom, lat: station.lat, lon: station.lon, altitude: station.altitude,
      distanceKm: Math.round(choix.distanceKm * 10) / 10,
      ecartAltitudeM: altitude !== null && altitude !== '' && altitude !== undefined && Number.isFinite(alt) && station.altitude !== null
        ? Math.round(station.altitude - alt) : null,
    },
    stationsEcartees: choix.ecartees.map(s => s.nom),
    ...indicateurs(mf.joursDeStation(station, periode)),
  }
}

/**
 * Lance l'analyse, puis calcule les indicateurs. `source` : 'open-meteo' (une requête,
 * position arrondie) ou 'meteo-france' (listage puis fichiers du département ; la
 * position sert seulement, sur l'appareil, à choisir la station la plus proche).
 * → { source, position, periode, calculeLe, gel, … } (+ cellule ou station)
 */
export async function analyserClimat({
  source = 'open-meteo', position, altitude = null, departement = null,
  periode = periodeParDefaut(), telecharger = url => fetch(url), maintenant = new Date(),
}) {
  const arrondie = arrondirPosition(position)
  if (!arrondie) throw new Error("Renseigner d'abord la position du terrain (latitude et longitude).")
  const exacte = { lat: Number(position.lat), lon: Number(position.lon) }
  const resultat = source === 'meteo-france'
    ? await analyserMeteoFrance({ position: exacte, altitude, departement, periode, telecharger })
    : await analyserOpenMeteo({ arrondie, periode, telecharger })
  return { source, position: arrondie, periode, calculeLe: maintenant.toISOString(), ...resultat }
}

export const enregistrerAnalyse = analyse => db.climat.add(analyse)

/** Dernière analyse enregistrée, ou null. */
export async function derniereAnalyse() {
  return (await db.climat.orderBy('calculeLe').last()) ?? null
}

export const lireClimatActive = async () => (await getSetting('climatActive')) === true
export const activerClimat = actif => setSetting('climatActive', actif === true)

/** Source choisie, département de la station et nombre d'années : { source, departement, annees }. */
export const lireChoixClimat = async () => ({ source: 'open-meteo', departement: '', annees: ANNEES_PAR_DEFAUT, ...(await getSetting('climatChoix')) })
export const enregistrerChoixClimat = choix => setSetting('climatChoix', choix)

/**
 * Dates de gel proposées pour le terrain (réglage `gel`, F1.7) : médiane et « 1 année sur
 * 5 » de la dernière gelée, médiane de la première gelée d'automne ; le risque déjà choisi
 * est gardé. null s'il n'y a pas de médiane, ou si la dernière gelée tombe avant le
 * 1er janvier (la saisie des dates de gel ne connaît que l'année civile).
 */
export function gelPropose(analyse, gelActuel) {
  const { mediane, quintile } = analyse?.gel?.derniere ?? {}
  const auPrintemps = d => d && Number(d.slice(0, 2)) <= 6
  if (!auPrintemps(mediane) || !auPrintemps(quintile)) return null
  return {
    derniere: { mediane, quintile },
    premiere: analyse.gel.premiere?.mediane ?? null,
    risque: gelActuel?.risque ?? 'mediane',
  }
}

/**
 * ET0 (mm par jour : médiane du mois ÷ nombre de jours) et pluie (médiane du mois, mm)
 * proposées pour le besoin en eau (F1.5) : { et0MmJour, pluieMm, mois }, ou null.
 * et0MmJour vaut null avec la source Météo-France (pas d'ET0 dans ses fichiers).
 */
export const eauProposee = (analyse, mois) => eauDuMois(analyse?.eau, mois)

/** Date moyenne où le sol atteint `temperatureC` (seuil entier supérieur), ou null. */
export function solPourTemperature(analyse, temperatureC) {
  if (typeof temperatureC !== 'number' || !Number.isFinite(temperatureC)) return null
  return analyse?.sol?.parSeuil?.[String(Math.max(0, Math.ceil(temperatureC)))] ?? null
}

// ─── Projections de jours très chauds (Climadiag, #29) ────────────────────────
// Gardées à part des analyses d'historique (réglage `climatProjections`).

export const ATTRIBUTION_PROJECTIONS = proj.ATTRIBUTION
export const HOTE_PROJECTIONS = proj.HOTE
export const LETTRES_MIN_COMMUNE = 2

const obtenirJson = async (telecharger, url) => (await obtenir(telecharger, url)).json()

/** Communes dont le nom contient `nom` : [{ code, nom }] (20 au plus). Seul `nom` part. */
export async function chercherCommunes(nom, { telecharger = url => fetch(url) } = {}) {
  const cherche = String(nom ?? '').trim()
  if (cherche.length < LETTRES_MIN_COMMUNE) throw new Error(`Saisir au moins ${LETTRES_MIN_COMMUNE} lettres du nom de la commune.`)
  return proj.lireCommunes(await obtenirJson(telecharger, proj.urlRechercheCommune(cherche)))
}

/** → { commune, reference, horizons: [{ annee, basse, mediane, haute }], obtenuLe } */
export async function obtenirProjections(commune, { telecharger = url => fetch(url), maintenant = new Date() } = {}) {
  const reponse = await obtenirJson(telecharger, proj.urlProjections(commune.code))
  return { commune: { code: commune.code, nom: commune.nom }, ...proj.lireProjectionsCommune(reponse), obtenuLe: maintenant.toISOString() }
}

export const enregistrerProjections = p => setSetting('climatProjections', p)
export const lireProjections = async () => (await getSetting('climatProjections')) ?? null
