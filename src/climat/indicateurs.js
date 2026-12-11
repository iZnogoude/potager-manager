// Indicateurs d'eau, de sol, de chaleur et de tendance (CDC F2.5, §11, #28). Fonctions
// pures, communes aux sources : une série quotidienne
// [{ date: 'AAAA-MM-JJ', tmin, tmax, pluie, et0, sol }], une valeur absente valant null
// (Météo-France ne publie ni ET0 ni température du sol). Module interne : passer par
// index.js.
//
// Méthode (choix validés par le mainteneur le 2026-12-11) :
// - pluie et ET0 : total de chaque mois complet (un jour manquant écarte ce mois-là),
//   puis médiane des années ; différence = médiane de la pluie − médiane de l'ET0 ;
// - sol : pour chaque saison, premier jour entre le 1er janvier et le 30 juin où la
//   moyenne des 7 derniers jours de température du sol atteint le seuil ; la date
//   moyenne ne compte que les années où le seuil est franchi dans cet intervalle ; les
//   années où il est déjà atteint au 1er janvier, ou jamais avant le 30 juin, sont
//   comptées à part ; moyenne arrondie au jour suivant (prudent : plus tard) ;
// - jours chauds : Tmax ≥ 30 °C et ≥ 35 °C, moyenne par saison complète ;
// - tendance : saisons complètes coupées en deux moitiés (15 et 15 sur 30 ans, 10 et 10
//   sur 20, 5 et 5 sur 10) ; gelées comparées par leur date moyenne (une médiane exige
//   plus de 15 années de gel), arrondie vers la date prudente ; le décalage est l'écart
//   entre les deux dates affichées.

import { indexSaison, jourMoisDeIndex, SEUIL_GEL_C } from './gelees.js'

export const SEUILS_CHALEUR_C = [30, 35]
export const SEUILS_SOL_C = Array.from({ length: 36 }, (_, i) => i) // 0 à 35 °C
const FENETRE_SOL_JOURS = 7

const ok = v => typeof v === 'number' && Number.isFinite(v)
const dixieme = v => Math.round(v * 10) / 10 + 0
const moyenne = l => l.reduce((t, v) => t + v, 0) / l.length
const bissextile = a => a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0)
const joursDuMois = (a, m) => [31, bissextile(a) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
const anneeDeSaison = date => {
  const a = Number(date.slice(0, 4))
  return Number(date.slice(5, 7)) >= 7 ? a : a - 1
}

function mediane(valeurs) {
  const t = [...valeurs].sort((a, b) => a - b)
  const n = t.length
  return (t[(n - 1) >> 1] + t[n >> 1]) / 2
}

/** Saisons (juillet-juin) dont chaque jour a une valeur pour `champ` : Map(année → jours). */
function saisonsCompletes(jours, champ) {
  const parSaison = new Map()
  for (const j of jours) {
    const a = anneeDeSaison(j.date)
    if (!parSaison.has(a)) parSaison.set(a, [])
    parSaison.get(a).push(j)
  }
  const completes = new Map()
  for (const [a, liste] of parSaison) {
    const attendus = bissextile(a + 1) ? 366 : 365
    if (liste.length === attendus && new Set(liste.map(j => j.date)).size === attendus && liste.every(j => ok(j[champ]))) {
      completes.set(a, liste)
    }
  }
  return new Map([...completes].sort((x, y) => x[0] - y[0]))
}

/** Pluie et ET0 par mois : [{ mois, pluieMm, et0Mm, ecartMm, annees }] (12 lignes). */
export function indicateursEau(jours) {
  const totaux = new Map() // 'AAAA-MM' → { n, pluie, et0, et0Complete }
  for (const j of jours) {
    const cle = j.date.slice(0, 7)
    const t = totaux.get(cle) ?? { n: 0, pluie: 0, et0: 0, pluieOk: true, et0Ok: true }
    t.n++
    if (ok(j.pluie)) t.pluie += j.pluie; else t.pluieOk = false
    if (ok(j.et0)) t.et0 += j.et0; else t.et0Ok = false
    totaux.set(cle, t)
  }
  const parMois = []
  for (let m = 1; m <= 12; m++) {
    const pluies = []
    const et0s = []
    for (const [cle, t] of totaux) {
      const [a, mm] = cle.split('-').map(Number)
      if (mm !== m || t.n !== joursDuMois(a, m)) continue
      if (t.pluieOk) pluies.push(t.pluie)
      if (t.et0Ok) et0s.push(t.et0)
    }
    const pluie = pluies.length ? mediane(pluies) : null
    const et0 = et0s.length ? mediane(et0s) : null
    parMois.push({
      mois: m,
      pluieMm: pluie === null ? null : dixieme(pluie),
      et0Mm: et0 === null ? null : dixieme(et0),
      ecartMm: pluie === null || et0 === null ? null : dixieme(dixieme(pluie) - dixieme(et0)),
      annees: pluies.length,
    })
  }
  return { parMois }
}

/**
 * Date moyenne où le sol atteint chaque seuil de SEUILS_SOL_C :
 * { parSeuil: { '10': { moyenne: 'MM-JJ'|null, annees, desJanvier, jamais } }, saisons },
 * ou null si la série n'a pas de température du sol.
 */
export function indicateursSol(jours) {
  const saisons = saisonsCompletes(jours, 'sol')
  if (!saisons.size) return null
  const parSeuil = Object.fromEntries(SEUILS_SOL_C.map(s => [String(s), { rangs: [], desJanvier: 0, jamais: 0 }]))
  for (const liste of saisons.values()) {
    const tries = [...liste].sort((x, y) => (x.date < y.date ? -1 : 1))
    const k0 = tries.findIndex(j => j.date.slice(5) === '01-01')
    const glissante = k => moyenne(tries.slice(k - FENETRE_SOL_JOURS + 1, k + 1).map(j => j.sol))
    const moyennes = tries.slice(k0).map((j, i) => ({ date: j.date, m: glissante(k0 + i) }))
    for (const seuil of SEUILS_SOL_C) {
      const r = parSeuil[String(seuil)]
      const atteint = moyennes.find(x => x.m >= seuil)
      if (!atteint) r.jamais++
      else if (atteint.date.slice(5) === '01-01') r.desJanvier++
      else r.rangs.push(indexSaison(atteint.date))
    }
  }
  return {
    saisons: saisons.size,
    parSeuil: Object.fromEntries(Object.entries(parSeuil).map(([s, { rangs, desJanvier, jamais }]) => [s, {
      moyenne: rangs.length ? jourMoisDeIndex(Math.ceil(moyenne(rangs))) : null,
      annees: rangs.length, desJanvier, jamais,
    }])),
  }
}

const chauds = (liste, seuil) => liste.filter(j => j.tmax >= seuil).length

/** Jours chauds par an : { jours30ParAn, jours35ParAn, saisons }. */
export function indicateursChaleur(jours) {
  const saisons = [...saisonsCompletes(jours, 'tmax').values()]
  const parAn = seuil => (saisons.length ? dixieme(moyenne(saisons.map(l => chauds(l, seuil)))) : null)
  return { jours30ParAn: parAn(30), jours35ParAn: parAn(35), saisons: saisons.length }
}

function moitie(saisonsTmin, saisonsTmax, annees) {
  const gels = annees.map(a => saisonsTmin.get(a)?.filter(j => j.tmin <= SEUIL_GEL_C).map(j => j.date).sort()).filter(g => g?.length)
  const avecTmin = annees.filter(a => saisonsTmin.has(a))
  const avecTmax = annees.filter(a => saisonsTmax.has(a))
  const rangDerniere = gels.length ? Math.ceil(moyenne(gels.map(g => indexSaison(g.at(-1))))) : null
  const rangPremiere = gels.length ? Math.floor(moyenne(gels.map(g => indexSaison(g[0])))) : null
  const parAn = (liste, f) => (liste.length ? dixieme(moyenne(liste.map(f))) : null)
  return {
    resume: {
      de: annees[0],
      a: annees.at(-1),
      derniereGelee: rangDerniere === null ? null : jourMoisDeIndex(rangDerniere),
      premiereGelee: rangPremiere === null ? null : jourMoisDeIndex(rangPremiere),
      anneesAvecGel: gels.length,
      joursDeGel: parAn(avecTmin, a => saisonsTmin.get(a).filter(j => j.tmin <= SEUIL_GEL_C).length),
      jours30: parAn(avecTmax, a => chauds(saisonsTmax.get(a), 30)),
      jours35: parAn(avecTmax, a => chauds(saisonsTmax.get(a), 35)),
    },
    rangDerniere,
    rangPremiere,
  }
}

/**
 * Premières et dernières années de la période : { premieres, dernieres, decalage } ;
 * décalage en jours (négatif = plus tôt dans les dernières années), null s'il manque.
 */
export function comparaisonMoities(jours) {
  const saisonsTmin = saisonsCompletes(jours, 'tmin')
  const saisonsTmax = saisonsCompletes(jours, 'tmax')
  const annees = [...new Set([...saisonsTmin.keys(), ...saisonsTmax.keys()])].sort((a, b) => a - b)
  const n = Math.floor(annees.length / 2)
  if (n < 1) return null
  const avant = moitie(saisonsTmin, saisonsTmax, annees.slice(0, n))
  const apres = moitie(saisonsTmin, saisonsTmax, annees.slice(-n))
  const ecart = (x, y) => (x === null || y === null ? null : y - x)
  return {
    premieres: avant.resume,
    dernieres: apres.resume,
    decalage: {
      derniereGeleeJours: ecart(avant.rangDerniere, apres.rangDerniere),
      premiereGeleeJours: ecart(avant.rangPremiere, apres.rangPremiere),
    },
  }
}

/** ET0 (mm par jour) et pluie (mm) d'un mois, pour le besoin en eau (F1.5). */
export function eauDuMois(eau, mois) {
  const ligne = eau?.parMois?.find(l => l.mois === mois)
  if (!ligne) return null
  return {
    et0MmJour: ligne.et0Mm === null ? null : dixieme(ligne.et0Mm / joursDuMois(2001, mois)),
    pluieMm: ligne.pluieMm,
    mois,
  }
}
