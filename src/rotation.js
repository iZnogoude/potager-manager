// Rotation des cultures (CDC F1.6) : familles passées sur chaque planche et alerte de
// retour trop tôt, selon les groupes et les cycles de 3 ou 4 ans de la RHS
// (source `rhs-rotation`). Les plantes que la RHS place hors rotation ne comptent pas.
import { getSetting, setSetting } from './db/database.js'

export const CYCLES = [3, 4]
export const lireCycle = async () => (await getSetting('cycleRotation')) ?? CYCLES[0]
export const enregistrerCycle = annees => setSetting('cycleRotation', annees)

const valeur = champ => (typeof champ === 'string' ? champ : champ?.valeur) || null
export const familleDe = plante => valeur(plante?.famille)

/**
 * Ce qui a occupé une planche, d'après les cultures et le journal, saisons récentes
 * d'abord : [{ saison, planteIds }].
 */
export function historiqueRotation({ plancheId, cultures, journal }) {
  const saisons = new Map()
  const ajouter = (saison, planteId) => {
    if (!saisons.has(saison)) saisons.set(saison, new Set())
    saisons.get(saison).add(planteId)
  }
  for (const c of cultures) if (c.plancheId === plancheId) ajouter(c.saison, c.planteId)
  const ici = journal.filter(e => e.plancheId === plancheId && e.planteId)
  const annee = e => Number(e.date.slice(0, 4))
  for (const e of ici) if (e.type === 'semis' || e.type === 'plantation') ajouter(annee(e), e.planteId)
  // Une récolte seule fait foi, sauf si elle termine une culture de l'année précédente
  for (const e of ici) {
    if (e.type === 'recolte' && !saisons.get(annee(e) - 1)?.has(e.planteId)) ajouter(annee(e), e.planteId)
  }
  return [...saisons].sort((a, b) => b[0] - a[0]).map(([saison, ids]) => ({ saison, planteIds: [...ids] }))
}

/**
 * Retour trop tôt d'une famille (ou d'un groupe de la RHS) si `planteId` est cultivée en
 * `saison` : { famille (null si seul le groupe revient), groupe, derniereSaison,
 * saisonConseillee, planteIds } ou null.
 */
export function alerteRotation({ plancheId, planteId, saison, cycle, plantes, cultures, journal }) {
  const parId = new Map(plantes.map(p => [p.id, p]))
  const suivie = p => p && valeur(p.groupeRotation) !== 'hors-rotation'
  const plante = parId.get(planteId)
  if (!suivie(plante)) return null
  const famille = familleDe(plante)
  const groupe = valeur(plante.groupeRotation)
  const proche = id => {
    const autre = parId.get(id)
    return suivie(autre) && ((famille && familleDe(autre) === famille) || (groupe && valeur(autre.groupeRotation) === groupe))
  }
  for (const h of historiqueRotation({ plancheId, cultures, journal })) {
    if (h.saison >= saison || saison - h.saison >= cycle) continue
    const planteIds = h.planteIds.filter(proche)
    if (planteIds.length) {
      // `famille` seulement si elle revient vraiment : sinon c'est le groupe seul
      const memeFamille = planteIds.some(id => familleDe(parId.get(id)) === famille)
      return { famille: memeFamille ? famille : null, groupe, derniereSaison: h.saison, saisonConseillee: h.saison + cycle, planteIds }
    }
  }
  return null
}
