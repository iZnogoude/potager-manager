// Chaleur et sécheresse (CDC F1.13, #25) : conseils de protection pendant les fortes
// chaleurs (arrosage, ombrage, paillage, gestes), chacun avec son niveau de preuve et ses
// sources, et tolérance à la chaleur par plante. Toutes les valeurs viennent de
// src/data/chaleur.json. Une plante absente de `tolerance`, ou sans `seuilC`, est une
// lacune : aucun seuil n'est deviné.
//
// `conseilsChaleur` est le point d'accroche des alertes canicule de la météo à venir
// (F2.3) : elle reçoit la température maximale prévue et les plantes cultivées.
import DONNEES from './data/chaleur.json'
import SOURCES from './data/sources.json'

export const THEMES_CHALEUR = [
  { cle: 'arrosage', titre: 'Arrosage' },
  { cle: 'ombrage', titre: 'Ombrage' },
  { cle: 'paillage', titre: 'Paillage' },
  { cle: 'gestes', titre: 'Autres gestes' },
]

const THEMES = new Set(THEMES_CHALEUR.map(t => t.cle))
const texte = t => typeof t === 'string' && t.trim() !== ''

function validerConseil(c, ids, niveaux) {
  const raisons = []
  if (!texte(c?.cle)) raisons.push('identifiant (cle) manquant')
  if (!texte(c?.texte)) raisons.push('texte manquant')
  if (!THEMES.has(c?.theme)) raisons.push(`thème inconnu « ${c?.theme} »`)
  if (!niveaux.has(c?.niveau)) raisons.push(`niveau inconnu « ${c?.niveau} »`)
  if (!Array.isArray(c?.sources) || c.sources.length === 0) raisons.push('conseil sans source')
  for (const id of c?.sources ?? []) if (!ids.has(id)) raisons.push(`source inconnue « ${id} »`)
  return raisons
}

function validerTolerance(t, ids, niveaux) {
  const raisons = []
  if (!texte(t?.plante)) raisons.push('plante manquante')
  if (!Array.isArray(t?.valeurs) || t.valeurs.length === 0) raisons.push('aucune valeur')
  for (const v of t?.valeurs ?? []) {
    if (!texte(v?.texte)) raisons.push('valeur sans texte')
    if (!niveaux.has(v?.niveau)) raisons.push(`niveau inconnu « ${v?.niveau} »`)
    if (!ids.has(v?.source)) raisons.push(`source inconnue « ${v?.source} »`)
  }
  if (t?.seuilC) {
    if (!Number.isFinite(t.seuilC.valeur)) raisons.push('seuil non chiffré')
    if (!ids.has(t.seuilC.source)) raisons.push(`source inconnue « ${t.seuilC.source} » (seuil)`)
  }
  return raisons
}

/** Lit le jeu livré : { conseils, tolerance acceptés, refuses: [{ cle, raisons }] }. */
export function chargerChaleur(donnees = DONNEES, sources = SOURCES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const niveaux = new Set(Object.keys(sources.niveaux))
  const conseils = []
  const tolerance = []
  const refuses = []
  for (const c of donnees.conseils ?? []) {
    const raisons = validerConseil(c, ids, niveaux)
    if (raisons.length) refuses.push({ cle: c?.cle ?? null, raisons })
    else conseils.push(c)
  }
  for (const t of donnees.tolerance ?? []) {
    const raisons = validerTolerance(t, ids, niveaux)
    if (raisons.length) refuses.push({ cle: t?.plante ?? null, raisons })
    else tolerance.push(t)
  }
  return { conseils, tolerance, refuses }
}

const charge = chargerChaleur()
export const CONSEILS_CHALEUR = charge.conseils
export const TOLERANCE_CHALEUR = charge.tolerance
export const LACUNES_CHALEUR = DONNEES.lacunes
export const SEUIL_OMBRAGE = DONNEES.seuilOmbrage

/** Tolérance sourcée d'une plante du catalogue, ou null (lacune). */
export const toleranceDe = cle => TOLERANCE_CHALEUR.find(t => t.plante === cle) ?? null

/**
 * Conseils pour une alerte de chaleur.
 * @param {{ tmaxC?: number, plantes?: string[] }} alerte  température maximale prévue
 *   (°C) et clés des plantes cultivées.
 * @returns {{ conseils, ombrer: boolean|null, plantes: {cle, seuilC, depasse, valeurs}[],
 *   sansDonnee: string[] }} — `ombrer` et `depasse` valent null sans température ou
 *   sans seuil sourcé.
 */
export function conseilsChaleur({ tmaxC, plantes = [] } = {}) {
  const connue = Number.isFinite(tmaxC)
  const resultat = { conseils: CONSEILS_CHALEUR, ombrer: connue ? tmaxC >= SEUIL_OMBRAGE.valeur : null, plantes: [], sansDonnee: [] }
  for (const cle of new Set(plantes)) {
    const t = toleranceDe(cle)
    if (!t) { resultat.sansDonnee.push(cle); continue }
    const seuilC = t.seuilC?.valeur ?? null
    resultat.plantes.push({ cle, seuilC, depasse: connue && seuilC !== null ? tmaxC >= seuilC : null, valeurs: t.valeurs })
  }
  return resultat
}
