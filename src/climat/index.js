// Climat du terrain (CDC F2.5, §11) : entrée publique unique du module. Les écrans
// n'importent que ce fichier ; l'accès au réseau est injecté (`telecharger`), ce qui
// permet de tester sur une réponse enregistrée et garantit qu'aucun envoi ne part sans
// action du jardinier.
//
// Ce qui est gardé (table `climat`) : les indicateurs seulement, jamais les données
// brutes. Fonction réseau facultative, désactivée par défaut (réglage `climatActive`).
import { db, getSetting, setSetting } from '../db/database.js'
import { indicateursGel } from './gelees.js'
import { HOTE, ATTRIBUTION, urlOpenMeteo, lireReponseOpenMeteo } from './openMeteo.js'

export { ANNEES_GEL_MIN } from './gelees.js'
export const ATTRIBUTION_OPEN_METEO = ATTRIBUTION
export const ANNEES_PAR_DEFAUT = 30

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

/** Accès réseau réel, injecté par l'écran au moment où le jardinier lance l'analyse. */
export async function telechargerJson(url) {
  const r = await fetch(url)
  const corps = await r.json().catch(() => null)
  if (!r.ok && !corps?.error) throw new Error(`Le service a répondu ${r.status} : analyse impossible.`)
  return corps
}

/**
 * Lance l'analyse : une requête, puis le calcul des indicateurs.
 * → { source, position, cellule, periode, calculeLe, gel }
 */
export async function analyserClimat({ position, periode = periodeParDefaut(), telecharger, maintenant = new Date() }) {
  const arrondie = arrondirPosition(position)
  if (!arrondie) throw new Error("Renseigner d'abord la position du terrain (latitude et longitude).")
  const { url } = requeteOpenMeteo(arrondie, periode)
  const { cellule, jours } = lireReponseOpenMeteo(await telecharger(url))
  return {
    source: 'open-meteo',
    position: arrondie,
    cellule,
    periode,
    calculeLe: maintenant.toISOString(),
    gel: indicateursGel(jours),
  }
}

export const enregistrerAnalyse = analyse => db.climat.add(analyse)

/** Dernière analyse enregistrée, ou null. */
export async function derniereAnalyse() {
  return (await db.climat.orderBy('calculeLe').last()) ?? null
}

export const lireClimatActive = async () => (await getSetting('climatActive')) === true
export const activerClimat = actif => setSetting('climatActive', actif === true)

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
