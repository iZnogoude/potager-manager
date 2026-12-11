// Source Météo-France : données climatologiques de base quotidiennes, par département
// (data.gouv.fr, Licence Ouverte 2.0). Mesures de stations contrôlées.
// Jeu lu le 2026-12-07 : https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes
// Champs (Q_descriptif_champs_RR-T-Vent.csv) : TN et TX = températures minimale et maximale
// sous abri (°C), RR = hauteur de pluie du jour (mm) ; codes qualité QTN, QTX, QRR : 9 filtrée,
// 0 protégée, 1 validée, 2 douteuse en cours de vérification. Ni ET0 ni température du sol.
// Une valeur douteuse compte ici comme manquante. Module interne : passer par index.js.

export const HOTE = 'meteofrance.s3.sbg.io.cloud.ovh.net'
const PREFIXE = 'data/synchro_ftp/BASE/QUOT/'

export const ATTRIBUTION = {
  texte: 'Données météo : Météo-France, données climatologiques de base quotidiennes (data.gouv.fr)',
  url: 'https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes',
  licence: 'Licence Ouverte 2.0',
  licenceUrl: 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0',
  modifications: 'Indicateurs calculés par Potager Manager à partir des températures et de la pluie quotidiennes.',
}

/** Listage des fichiers d'un département (seule information envoyée : son numéro). */
export const urlListe = departement => `https://${HOTE}/?list-type=2&prefix=${PREFIXE}Q_${departement}_`

const annee = date => Number(date.slice(0, 4))

/**
 * Fichiers « températures, pluie, vent » qui couvrent la période, d'après le listage XML.
 * Les noms portent leurs années (`previous-1950-2024`, `latest-2025-2026`, `avant-1949`) :
 * rien n'est codé en dur, le découpage peut changer chaque année.
 */
export function fichiersDeLaPeriode(xml, departement, periode) {
  const motif = new RegExp(`^${PREFIXE}Q_${departement}_(?:(?:previous|latest)-(\\d{4})-(\\d{4})|avant-(\\d{4}))_RR-T-Vent\\.csv\\.gz$`)
  const fichiers = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)]
    .map(m => ({ cle: m[1], m: m[1].match(motif) }))
    .filter(f => f.m)
    .map(({ cle, m }) => ({ cle, de: m[3] ? 0 : Number(m[1]), a: Number(m[3] ?? m[2]) }))
  if (!fichiers.length) throw new Error(`Aucun fichier de données quotidiennes publié pour le département ${departement}.`)
  const debut = annee(periode.debut)
  const fin = annee(periode.fin)
  for (let a = debut; a <= fin; a++) {
    if (!fichiers.some(f => f.de <= a && a <= f.a)) throw new Error(`Météo-France ne publie pas encore l'année ${a} pour ce département.`)
  }
  return fichiers
    .filter(f => f.de <= fin && f.a >= debut)
    .sort((x, y) => x.de - y.de)
    .map(f => `https://${HOTE}/${f.cle}`)
}

const JOUR_MS = 86400000
const jourUtc = date => Date.UTC(annee(date), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)))
const isoUtc = date => Date.parse(`${date}T00:00:00Z`)
const nombreDeJours = periode => (isoUtc(periode.fin) - isoUtc(periode.debut)) / JOUR_MS + 1

/** Lignes d'un fichier CSV compressé (gzip), lu en flux : le fichier entier ne tient pas en mémoire. */
async function* lignes(flux) {
  const lecteur = flux.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader()
  let reste = ''
  for (;;) {
    const { value, done } = await lecteur.read()
    if (done) break
    const morceaux = (reste + value).split('\n')
    reste = morceaux.pop()
    yield* morceaux
  }
  if (reste) yield reste
}

// Colonne de valeur → colonne de qualité et champ de la station.
const MESURES = [['TN', 'QTN', 'tmin'], ['TX', 'QTX', 'tmax'], ['RR', 'QRR', 'pluie']]

/**
 * Stations des fichiers et leurs mesures sur la période :
 * Map(numéro → { num, nom, lat, lon, altitude, tmin, tmax, pluie: Float32Array, NaN = manquant }).
 */
export async function lireStations(flux, periode) {
  const debut = isoUtc(periode.debut)
  const n = nombreDeJours(periode)
  const stations = new Map()
  for (const f of flux) {
    let col = null
    for await (const brute of lignes(f)) {
      const ligne = brute.replace(/\r$/, '')
      if (!ligne) continue
      const c = ligne.split(';')
      if (!col) { col = Object.fromEntries(c.map((nom, i) => [nom, i])); continue }
      const i = (jourUtc(c[col.AAAAMMJJ]) - debut) / JOUR_MS
      if (!(i >= 0 && i < n)) continue
      let s = stations.get(c[col.NUM_POSTE])
      if (!s) {
        s = {
          num: c[col.NUM_POSTE], nom: c[col.NOM_USUEL], lat: Number(c[col.LAT]), lon: Number(c[col.LON]),
          altitude: c[col.ALTI] === '' ? null : Number(c[col.ALTI]),
          ...Object.fromEntries(MESURES.map(([, , champ]) => [champ, new Float32Array(n).fill(NaN)])),
        }
        stations.set(s.num, s)
      }
      for (const [valeur, qualite, champ] of MESURES) {
        const v = c[col[valeur]]
        if (v !== '' && v !== undefined && c[col[qualite]] !== '2') s[champ][i] = Number(v)
      }
    }
  }
  return stations
}

/** Distance à vol d'oiseau en km (formule de haversine, rayon terrestre moyen 6 371 km). */
export function distanceKm(a, b) {
  const rad = d => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Station la plus proche du terrain dont la série est complète (aucun jour manquant) :
 * { station, distanceKm, ecartees: stations plus proches mais incomplètes } ou null.
 */
export function stationLaPlusProche(stations, position) {
  const triees = [...stations.values()]
    .map(station => ({ station, distanceKm: distanceKm(position, station) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
  const k = triees.findIndex(({ station }) => station.tmin.every(Number.isFinite))
  if (k < 0) return null
  return { ...triees[k], ecartees: triees.slice(0, k).map(t => t.station) }
}

const dixieme = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null)

/** Série quotidienne d'une station, au format des indicateurs ; pas d'ET0 ni de sol. */
export function joursDeStation(station, periode) {
  const debut = isoUtc(periode.debut)
  return Array.from(station.tmin, (t, i) => ({
    date: new Date(debut + i * JOUR_MS).toISOString().slice(0, 10),
    tmin: dixieme(t),
    tmax: dixieme(station.tmax[i]),
    pluie: dixieme(station.pluie[i]),
    et0: null,
    sol: null,
  }))
}
