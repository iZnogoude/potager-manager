// Carte du terrain (CDC F2.1, #32) : placer le terrain sur une carte OpenStreetMap pour
// renseigner la position GPS et l'orientation. Facultative, désactivée par défaut (réglage
// `carteActive`) ; l'application reste complète sans elle. Politique des tuiles lue le
// 2026-12-11 : https://operations.osmfoundation.org/policies/tiles/ (URL HTTPS exacte,
// attribution visible, pas de préchargement ni d'usage hors ligne, en-tête Referer conservé).
// Règles d'attribution : https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
import { getSetting, setSetting } from '../db/database.js'

export const HOTE_TUILES = 'https://tile.openstreetmap.org'
export const URL_TUILES = `${HOTE_TUILES}/{z}/{x}/{y}.png`

export const ATTRIBUTION = {
  texte: '© OpenStreetMap contributors',
  url: 'https://www.openstreetmap.org/copyright',
  licence: 'ODbL',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/',
}

export const lireCarteActive = async () => (await getSetting('carteActive')) === true
export const activerCarte = actif => setSetting('carteActive', actif === true)

const RAYON_TERRE_M = 6371008.8

/**
 * Cap géographique (degrés depuis le nord, sens horaire) vers lequel regarde le haut du plan.
 * Sur le plan, le nord est tourné de `nord`° dans le sens horaire (src/zones.js, vecteur) ;
 * le haut du plan regarde donc au cap opposé.
 */
export function capHautDuPlan(nord) {
  const n = Number(nord)
  const angle = Number.isFinite(n) ? n : 0
  return (((360 - angle) % 360) + 360) % 360
}

/** Point situé à `distanceM` mètres de `depart` au cap `capDeg` (sphère, suffisant à l'échelle d'un terrain). */
export function pointADistance({ lat, lon }, capDeg, distanceM) {
  const rad = d => d * Math.PI / 180
  const delta = distanceM / RAYON_TERRE_M
  const cap = rad(capDeg), phi1 = rad(lat), lambda1 = rad(lon)
  const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(cap))
  const lambda2 = lambda1 + Math.atan2(
    Math.sin(cap) * Math.sin(delta) * Math.cos(phi1),
    Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
  )
  return { lat: phi2 * 180 / Math.PI, lon: lambda2 * 180 / Math.PI }
}

const micro = v => Math.round(v * 1e6) / 1e6

/**
 * Position cliquée ou déplacée sur la carte → { lat, lon } au micro-degré, dans les bornes
 * de la saisie manuelle ; null si la latitude est hors plage. Leaflet peut rendre une
 * longitude hors de -180…180 quand on a fait défiler la carte répétée.
 */
export function positionDepuisCarte({ lat, lng }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90) return null
  const lon = ((((lng + 180) % 360) + 360) % 360) - 180
  return { lat: micro(lat), lon: micro(lon) }
}
