// Mise en forme lisible des valeurs du catalogue de plantes (src/data/plantes.json).

const nombre = n => String(n).replace('.', ',')

/** « 10 à 15 cm », « 46 cm », « au moins 2 sem. » ; null si pas de valeur. */
export function plage(v, unite = '') {
  if (!v || v.min === undefined || v.min === null) return null
  const u = unite ? ` ${unite}` : ''
  if (v.max === null || v.max === undefined) return `au moins ${nombre(v.min)}${u}`
  if (v.min === v.max) return `${nombre(v.min)}${u}`
  return `${nombre(v.min)} à ${nombre(v.max)}${u}`
}

const sem = n => `${n} semaine${n > 1 ? 's' : ''}`

/** Période exprimée en semaines par rapport à la dernière gelée (négatif = avant). */
export function semainesGelee({ min, max }) {
  const G = 'la dernière gelée'
  if (max === null || max === undefined) {
    return min <= 0 ? `après ${G}` : `${sem(min)} ou plus après ${G}`
  }
  if (min === 0 && max === 0) return `à la date de dernière gelée`
  if (max <= 0) {
    const a = -max, b = -min
    return a === b ? `${sem(b)} avant ${G}` : `${a} à ${sem(b)} avant ${G}`
  }
  if (min >= 0) return min === max ? `${sem(max)} après ${G}` : `${min} à ${sem(max)} après ${G}`
  return `de ${sem(-min)} avant à ${sem(max)} après ${G}`
}

export const MODES = { repiquage: 'Repiquer', semis: 'Semer en place', plantation: 'Planter' }
const CONDITIONS = { 'sol-degele': 'dès que le sol est dégelé' }

/** Une façon de mettre la plante en place, en une phrase. */
export function miseEnPlace(o) {
  const verbe = MODES[o.mode] ?? o.mode
  if (o.semaines) return `${verbe} ${semainesGelee(o.semaines)}`
  if (o.solMinC !== undefined) return `${verbe} quand le sol atteint ${nombre(o.solMinC)} °C`
  if (o.condition) return `${verbe} ${CONDITIONS[o.condition] ?? o.condition}`
  return verbe
}

export function germination(g) {
  const parties = [`min. ${nombre(g.min)} °C`]
  if (g.optimum !== undefined) {
    parties.push(`optimum ${nombre(g.optimum)} °C` + (g.plageOptimale ? ` (plage ${plage(g.plageOptimale, '°C')})` : ''))
  } else if (g.plageOptimale) parties.push(`optimum ${plage(g.plageOptimale, '°C')}`)
  if (g.max !== undefined) parties.push(`max. ${nombre(g.max)} °C`)
  return parties.join(' · ')
}

export function kc(k) {
  return [
    k.ini !== undefined && `initial ${nombre(k.ini)}`,
    k.mid !== undefined && `pleine croissance ${nombre(k.mid)}`,
    k.end && `fin ${plage(k.end)}`,
  ].filter(Boolean).join(' · ')
}

const DEPUIS = { semis: 'le semis', repiquage: 'le repiquage', plantation: 'la plantation' }
export function recolte(r) {
  return `${plage(r, 'jours')} après ${DEPUIS[r.depuis] ?? r.depuis}`
}

export const GROUPES_ROTATION = {
  choux: 'choux (Brassicacées)',
  legumineuses: 'légumineuses',
  alliacees: 'alliacées',
  solanacees: 'solanacées',
  racines: 'racines',
  'hors-rotation': 'hors rotation',
}
export const RUSTICITES = {
  rustique: 'rustique',
  'semi-rustique': 'semi-rustique',
  frileuse: 'frileuse',
  'tres-frileuse': 'très frileuse',
}

/** Valeur simple d'un champ codé, en clair. */
export function valeurSimple(champ, v) {
  if (champ === 'groupeRotation') return GROUPES_ROTATION[v] ?? v
  if (champ === 'rusticite') return RUSTICITES[v] ?? v
  if (champ === 'frileuse') return v ? 'oui, craint le gel' : 'non'
  return String(v)
}
