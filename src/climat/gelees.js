// Indicateurs de gelée tirés d'une série quotidienne de températures minimales (CDC F2.5,
// §11). Fonctions pures, communes à toutes les sources (Open-Meteo, Météo-France).
//
// Méthode (validée par le mainteneur le 2026-12-07) :
// - gel = Tmin ≤ 0 °C ; l'année va du 1er juillet au 30 juin (une « saison ») ;
// - les dates se comparent en jour/mois, le 29 février compté comme le 28 : une date
//   d'année bissextile ne glisse pas d'un jour ;
// - dernière gelée d'une saison = son dernier jour de gel ; première gelée = son premier ;
// - médiane : moyenne des deux dates du milieu, arrondie vers la date prudente (plus tard
//   au printemps, plus tôt en automne) ;
// - « 1 année sur 5 » : rang ⌈n/5⌉ en partant des plus tardives (printemps) ou des plus
//   précoces (automne), n = nombre d'années de gel ;
// - pas de médiane ni de quintile avec 15 années de gel ou moins (règle de Météo-France,
//   CDC §11) ;
// - une saison à laquelle il manque un jour ou une valeur est écartée et comptée.

export const SEUIL_GEL_C = 0
export const ANNEES_GEL_MIN = 16

const MOIS_SAISON = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6]
const LONGUEURS = [31, 31, 30, 31, 30, 31, 31, 28, 31, 30, 31, 30]
const DEBUT_MOIS = LONGUEURS.reduce((acc, l, i) => [...acc, acc[i] + l], [0])
const deux = n => String(n).padStart(2, '0')
const JOUR_MS = 86400000

/** Rang d'une date 'AAAA-MM-JJ' dans une saison de 365 jours (0 = 1er juillet). */
export function indexSaison(date) {
  const m = Number(date.slice(5, 7))
  const j = Math.min(Number(date.slice(8, 10)), m === 2 ? 28 : 31)
  return DEBUT_MOIS[MOIS_SAISON.indexOf(m)] + j - 1
}

/** Date 'MM-JJ' d'un rang de saison. */
export function jourMoisDeIndex(i) {
  const k = DEBUT_MOIS.findLastIndex(d => d <= i)
  return `${deux(MOIS_SAISON[k])}-${deux(i - DEBUT_MOIS[k] + 1)}`
}

const anneeDeSaison = date => {
  const a = Number(date.slice(0, 4))
  return Number(date.slice(5, 7)) >= 7 ? a : a - 1
}
const joursDansSaison = a => ((a + 1) % 4 === 0 && ((a + 1) % 100 !== 0 || (a + 1) % 400 === 0) ? 366 : 365)

function mediane(rangs, prudentPlusTard) {
  const n = rangs.length
  const milieu = (rangs[(n - 1) >> 1] + rangs[n >> 1]) / 2
  return prudentPlusTard ? Math.ceil(milieu) : Math.floor(milieu)
}

/** Médiane, quintile, extrême et nombre d'années, à partir des rangs de chaque année. */
function statistiques(rangs, printemps) {
  const tries = [...rangs].sort((a, b) => a - b)
  const n = tries.length
  const k = Math.ceil(n / 5)
  const assez = n >= ANNEES_GEL_MIN
  const date = i => jourMoisDeIndex(i)
  return {
    mediane: assez ? date(mediane(tries, printemps)) : null,
    quintile: assez ? date(printemps ? tries[n - k] : tries[k - 1]) : null,
    extreme: n ? date(printemps ? tries[n - 1] : tries[0]) : null,
    anneesAvecGel: n,
  }
}

/** Indicateurs de gelée d'une série [{ date: 'AAAA-MM-JJ', tmin: °C|null }]. */
export function indicateursGel(jours) {
  const parSaison = new Map()
  for (const j of jours) {
    const a = anneeDeSaison(j.date)
    if (!parSaison.has(a)) parSaison.set(a, [])
    parSaison.get(a).push(j)
  }

  const completes = new Map()
  let saisonsIncompletes = 0
  for (const [a, liste] of parSaison) {
    const valides = liste.filter(j => typeof j.tmin === 'number' && Number.isFinite(j.tmin))
    if (valides.length !== joursDansSaison(a) || new Set(valides.map(j => j.date)).size !== valides.length) {
      saisonsIncompletes++
      continue
    }
    const gels = valides.filter(j => j.tmin <= SEUIL_GEL_C).map(j => j.date).sort()
    completes.set(a, { nombre: gels.length, premiere: gels[0], derniere: gels.at(-1) })
  }

  const saisons = [...completes.values()]
  const avecGel = saisons.filter(s => s.nombre > 0)

  const durees = []
  for (const [a, s] of completes) {
    const suivante = completes.get(a + 1)
    if (s.derniere && suivante?.premiere) {
      durees.push((Date.parse(suivante.premiere) - Date.parse(s.derniere)) / JOUR_MS - 1)
    }
  }
  durees.sort((x, y) => x - y)

  return {
    saisons: saisons.length,
    saisonsIncompletes,
    derniere: statistiques(avecGel.map(s => indexSaison(s.derniere)), true),
    premiere: statistiques(avecGel.map(s => indexSaison(s.premiere)), false),
    saisonSansGel: {
      medianeJours: durees.length ? mediane(durees, false) : null,
      annees: durees.length,
    },
    joursDeGelParAn: saisons.length
      ? Math.round((saisons.reduce((t, s) => t + s.nombre, 0) / saisons.length) * 10) / 10
      : null,
  }
}
