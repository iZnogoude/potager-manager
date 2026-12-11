// Météo à venir (CDC F2.3, #30) : prévisions Open-Meteo sur 7 jours et alertes de gel, de
// chaleur et de fortes pluies. Facultative, désactivée par défaut (réglage `meteoActive`) ;
// seule la position arrondie part. Documentation lue le 2026-12-11 :
// https://open-meteo.com/en/docs
// Accès au réseau injecté (`telecharger`, même contrat que `fetch`).
import { getSetting, setSetting } from '../db/database.js'
import { arrondirPosition } from '../climat'
import SEUILS from '../data/meteo.json'

export { SEUILS }
export const HOTE = 'api.open-meteo.com'
export const JOURS = 7

export const ATTRIBUTION = {
  texte: 'Prévisions : Open-Meteo.com',
  url: 'https://open-meteo.com/',
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
}

const VARIABLES = { temperature_2m_min: 'tmin', temperature_2m_max: 'tmax', precipitation_sum: 'pluie' }

export function urlPrevisions({ lat, lon }) {
  const p = new URLSearchParams({
    latitude: String(lat), longitude: String(lon),
    daily: Object.keys(VARIABLES).join(','), timezone: 'auto', forecast_days: String(JOURS),
  })
  return `https://${HOTE}/v1/forecast?${p}`
}

/** → { jours: [{ date, tmin, tmax, pluie }], obtenuLe } */
export async function obtenirPrevisions({ position, telecharger = url => fetch(url), maintenant = new Date() }) {
  const arrondie = arrondirPosition(position)
  if (!arrondie) throw new Error("Renseigner d'abord la position du terrain (latitude et longitude).")
  const r = await telecharger(urlPrevisions(arrondie))
  const corps = await r.json().catch(() => null)
  if (corps?.error) throw new Error(`Open-Meteo a refusé la demande : ${corps.reason ?? 'raison non donnée'}.`)
  if (!r.ok) throw new Error(`Le service a répondu ${r.status}.`)
  const temps = corps?.daily?.time
  const series = Object.entries(VARIABLES).map(([nom, champ]) => [champ, corps?.daily?.[nom]])
  if (!Array.isArray(temps) || !temps.length || series.some(([, v]) => !Array.isArray(v) || v.length !== temps.length)) {
    throw new Error('Open-Meteo a envoyé une réponse inattendue.')
  }
  return {
    position: arrondie,
    jours: temps.map((date, i) => ({ date, ...Object.fromEntries(series.map(([champ, v]) => [champ, v[i]])) })),
    obtenuLe: maintenant.toISOString(),
  }
}

const REGLES = [
  ['gel', 'tmin', v => v <= SEUILS.gel.valeur],
  ['chaleur', 'tmax', v => v >= SEUILS.chaleur.valeur],
  ['pluie', 'pluie', v => v >= SEUILS.pluie.valeur],
]

/** [{ type: 'gel'|'chaleur'|'pluie', date, valeur }], dans l'ordre des jours. */
export const alertesMeteo = jours => jours.flatMap(j =>
  REGLES.filter(([, champ, depasse]) => Number.isFinite(j[champ]) && depasse(j[champ]))
    .map(([type, champ]) => ({ type, date: j.date, valeur: j[champ] })))

export const lireMeteoActive = async () => (await getSetting('meteoActive')) === true
export const activerMeteo = actif => setSetting('meteoActive', actif === true)
export const enregistrerPrevisions = p => setSetting('meteoPrevisions', p)
export const lirePrevisions = async () => (await getSetting('meteoPrevisions')) ?? null
