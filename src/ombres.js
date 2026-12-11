// Ombres portées des arbres (CDC F2.2, #33).
//
// Position du soleil : équations de « General Solar Position Calculations », NOAA Global
// Monitoring Division, https://gml.noaa.gov/grad/solcalc/solareqns.PDF (lu le 2026-12-11).
// Calcul fait en temps universel (fuseau 0) à partir de l'instant donné : le fuseau de
// l'appareil n'intervient que dans la saisie de la date et de l'heure. Sans réfraction
// atmosphérique : le soleil est « levé » quand sa hauteur géométrique dépasse 0°.

const RAD = Math.PI / 180

const bissextile = a => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0

/**
 * Position du soleil à un instant et en un lieu.
 * @param {{ date: Date, lat: number, lon: number }} p  lat, lon en degrés (est positif)
 * @returns {{ hauteurDeg: number, azimutDeg: number }}  azimut en degrés depuis le nord,
 *   sens horaire ; hauteur négative quand le soleil est sous l'horizon
 */
export function positionSoleil({ date, lat, lon }) {
  const annee = date.getUTCFullYear()
  const debut = Date.UTC(annee, 0, 1)
  const jour = Math.floor((date.getTime() - debut) / 86400000) + 1
  const heure = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600

  // Année fractionnaire (radians)
  const g = 2 * Math.PI / (bissextile(annee) ? 366 : 365) * (jour - 1 + (heure - 12) / 24)
  // Équation du temps (minutes) et déclinaison (radians)
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)

  // Temps solaire vrai (minutes) et angle horaire (degrés), fuseau 0
  const tst = heure * 60 + eqtime + 4 * lon
  const ha = tst / 4 - 180

  const phi = lat * RAD
  const cosZenith = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha * RAD)
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)))

  // Le document imprime cos(180 − θ) = −(sin(lat) cos(zénith) − sin(décl)) / (cos(lat) sin(zénith)).
  // Ce membre de droite vaut en réalité cos θ (formule classique de trigonométrie sphérique) :
  // pris pour cos(180 − θ), il placerait le soleil plein nord à midi en France, ce que
  // contredit la culmination plein sud vérifiée par les tests.
  const sinZ = Math.sin(zenith)
  let azimut
  if (Math.abs(Math.cos(phi) * sinZ) < 1e-12) {
    azimut = lat >= 0 ? 180 : 0 // soleil au zénith ou observateur au pôle : direction indéfinie
  } else {
    const c = -(Math.sin(phi) * Math.cos(zenith) - Math.sin(decl)) / (Math.cos(phi) * sinZ)
    const theta = Math.acos(Math.min(1, Math.max(-1, c))) / RAD // 0…180 : moitié est (matin)
    // L'arc cosinus ne donne que la moitié est ; l'après-midi (angle horaire positif) est à l'ouest
    azimut = normaliserHa(ha) > 0 ? 360 - theta : theta
  }
  return { hauteurDeg: 90 - zenith / RAD, azimutDeg: azimut }
}

// Angle horaire ramené dans −180…180
const normaliserHa = ha => ((((ha + 180) % 360) + 360) % 360) - 180

const nombre = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * Ombre d'un arbre sur un sol plat, en coordonnées du plan (cm, y vers le haut).
 * Couronne = boule de rayon `rayonCouronneM` dont le sommet est à `hauteurCm` ; son ombre est
 * une ellipse dans l'axe opposé au soleil. Le tronc va du pied au centre de l'ellipse.
 * @param {{ x: number, y: number, hauteurCm: number, rayonCouronneM: number }} arbre
 * @param {{ hauteurDeg: number, azimutDeg: number }} soleil  hauteur > 0
 * @param {number} nord  rotation du nord sur le plan, degrés sens horaire (réglage du terrain)
 */
export function ombreArbre(arbre, soleil, nord) {
  const r = arbre.rayonCouronneM * 100
  const centreCouronne = Math.max(arbre.hauteurCm - r, 0)
  const e = soleil.hauteurDeg * RAD
  // L'ombre part à l'opposé du soleil ; cap → plan comme `vecteur` (src/zones.js), y inversé
  const a = (soleil.azimutDeg + 180 + (Number(nord) || 0)) * RAD
  const direction = { x: Math.sin(a), y: Math.cos(a) }
  const distance = centreCouronne / Math.tan(e)
  return {
    arbreId: arbre.id,
    pied: { x: arbre.x, y: arbre.y },
    centre: { x: arbre.x + direction.x * distance, y: arbre.y + direction.y * distance },
    direction,
    demiLargeur: r,
    demiLongueur: r / Math.sin(e),
  }
}

/**
 * Ombres de tous les arbres placés, à un instant donné.
 * @returns {{ raison: null|'position'|'nuit', soleil: object|null, ombres: object[] }}
 *   raison : pourquoi il n'y a pas d'ombre (position du terrain non renseignée, soleil couché)
 */
export function ombresPortees({ terrain, arbres, date }) {
  const lat = nombre(terrain?.lat), lon = nombre(terrain?.lon)
  if (lat === null || lon === null) return { raison: 'position', soleil: null, ombres: [] }
  const soleil = positionSoleil({ date, lat, lon })
  if (soleil.hauteurDeg <= 0) return { raison: 'nuit', soleil, ombres: [] }
  const ombres = (arbres ?? [])
    .filter(a => nombre(a.x) !== null && nombre(a.y) !== null
      && nombre(a.hauteurCm) > 0 && nombre(a.rayonCouronneM) > 0)
    .map(a => ombreArbre(a, soleil, terrain?.nord))
  return { raison: null, soleil, ombres }
}
