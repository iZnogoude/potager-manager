// Rotation des cultures (CDC F1.6) : familles passées sur chaque planche et alerte de
// retour trop tôt, selon les groupes et les cycles de 3 ou 4 ans de la RHS
// (source `rhs-rotation`). Les plantes que la RHS place hors rotation ne comptent pas.
import { db, getSetting, setSetting } from './db/database.js'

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

// ─── plan de rotation pluriannuel (CDC F1.6, #17) ────────────────────────────
// Plans de la RHS (`rhs-rotation`) : chaque planche avance d'un groupe par an, dans
// l'ordre ci-dessous, puis recommence. `groupes` : valeurs de `groupeRotation` des plantes
// que le groupe du plan accueille. Le groupe « pommes de terre » de la RHS est la famille
// de la pomme de terre (pomme de terre, tomate).
const PLANS = {
  3: [
    { cle: 'pommes-de-terre', nom: 'Pommes de terre et tomates', groupes: ['solanacees'] },
    { cle: 'legumineuses-alliacees-racines', nom: 'Légumineuses, alliacées et racines', groupes: ['legumineuses', 'alliacees', 'racines'] },
    { cle: 'choux', nom: 'Choux', groupes: ['choux'] },
  ],
  4: [
    { cle: 'legumineuses', nom: 'Légumineuses', groupes: ['legumineuses'] },
    { cle: 'choux', nom: 'Choux', groupes: ['choux'] },
    { cle: 'pommes-de-terre', nom: 'Pommes de terre et tomates', groupes: ['solanacees'] },
    { cle: 'alliacees-racines', nom: 'Alliacées et racines', groupes: ['alliacees', 'racines'] },
  ],
}

/** Groupes du plan sur `cycle` ans, dans l'ordre où une planche les traverse. */
export function groupesDuPlan(cycle) {
  if (!PLANS[cycle]) throw new Error(`Cycle de rotation inconnu : ${cycle}`)
  return PLANS[cycle]
}

/**
 * Groupe prévu sur la planche d'un plan (`{ plancheId, anneeDebut, cycle, groupeDepart }`)
 * l'année `annee`, ou null (avant l'année 1, ou groupe de départ absent du cycle).
 */
export function groupePrevu(plan, annee) {
  const groupes = PLANS[plan?.cycle]
  const depart = groupes?.findIndex(g => g.cle === plan.groupeDepart) ?? -1
  if (depart < 0 || annee < plan.anneeDebut) return null
  return groupes[(depart + annee - plan.anneeDebut) % groupes.length]
}

/** Cycle complet de chaque plan depuis son année 1 : [{ plancheId, plan, annees: [{ annee, groupe }] }]. */
export function genererPlan(plans) {
  return plans.map(plan => {
    const annees = []
    if (groupePrevu(plan, plan.anneeDebut)) {
      for (let a = plan.anneeDebut; a < plan.anneeDebut + plan.cycle; a++) annees.push({ annee: a, groupe: groupePrevu(plan, a) })
    }
    return { plancheId: plan.plancheId, plan, annees }
  })
}

/**
 * Interculture entre l'année `annee` et la suivante : { annee, avant, apres, compatibles,
 * exclues: [{ espece, groupe, cote: 'avant' | 'apres' }] }, ou null hors du plan.
 * Un engrais vert de la famille des choux ou des légumineuses compte dans la rotation
 * (`rhs-engrais-verts`, `snhf-engrais-verts`) : il est écarté si le groupe d'avant ou
 * d'après accueille sa famille. Les autres familles n'ont pas de règle sourcée.
 */
export function interculture(plan, annee, especes) {
  const avant = groupePrevu(plan, annee)
  const apres = groupePrevu(plan, annee + 1)
  if (!avant || !apres) return null
  const compatibles = []
  const exclues = []
  for (const espece of especes) {
    const groupe = valeur(espece.groupeRotation)
    const cote = !groupe ? null : avant.groupes.includes(groupe) ? 'avant' : apres.groupes.includes(groupe) ? 'apres' : null
    if (cote) exclues.push({ espece, groupe, cote })
    else compatibles.push(espece)
  }
  return { annee, avant, apres, compatibles, exclues }
}

/**
 * Écarts entre le plan et ce que les cultures et le journal montrent cultivé, de l'année 1
 * à `jusqua` : [{ annee, prevu, horsPlan, sansGroupe, rien, ecart }]. `horsPlan` : plantes
 * suivies d'un autre groupe que celui prévu ; `sansGroupe` : plantes sans groupe RHS, non
 * comparées ; les plantes hors rotation sont ignorées.
 */
export function ecartsPlan({ plan, plantes, cultures, journal, jusqua }) {
  if (!groupePrevu(plan, plan.anneeDebut)) return []
  const parId = new Map(plantes.map(p => [p.id, p]))
  const historique = new Map(historiqueRotation({ plancheId: plan.plancheId, cultures, journal }).map(h => [h.saison, h.planteIds]))
  const resultat = []
  for (let annee = plan.anneeDebut; annee <= jusqua; annee++) {
    const prevu = groupePrevu(plan, annee)
    const ids = historique.get(annee) ?? []
    const groupe = id => valeur(parId.get(id)?.groupeRotation)
    const horsPlan = ids.filter(id => groupe(id) && groupe(id) !== 'hors-rotation' && !prevu.groupes.includes(groupe(id)))
    const sansGroupe = ids.filter(id => !groupe(id))
    resultat.push({ annee, prevu, horsPlan, sansGroupe, rien: ids.length === 0, ecart: horsPlan.length > 0 })
  }
  return resultat
}

// ─── plan enregistré (table `planRotation`, schéma 12) ───────────────────────

export const lirePlans = () => db.planRotation.toArray()

/** Place le groupe de l'année 1 sur une planche (une seule ligne par planche). */
export async function placerGroupe({ plancheId, anneeDebut, cycle, groupeDepart }) {
  const existant = await db.planRotation.where('plancheId').equals(plancheId).first()
  if (existant) await db.planRotation.update(existant.id, { anneeDebut, cycle, groupeDepart })
  else await db.planRotation.add({ plancheId, anneeDebut, cycle, groupeDepart, intercultures: {} })
}

/** Année 1 et cycle du plan, gardés même sans planche placée. */
export const lireReglagesPlan = () => getSetting('reglagesPlanRotation')

/** Année 1 et cycle de tout le plan ; un autre cycle efface les groupes (leurs clés changent). */
export async function reglerPlan({ anneeDebut, cycle }) {
  await setSetting('reglagesPlanRotation', { anneeDebut, cycle })
  await db.planRotation.toCollection().modify(p => {
    if (p.cycle !== cycle) { p.groupeDepart = null; p.intercultures = {} }
    p.anneeDebut = anneeDebut
    p.cycle = cycle
  })
}

/** Engrais vert choisi entre `annee` et la suivante (`cle` null : aucun). */
export async function choisirInterculture(plancheId, annee, cle) {
  await db.planRotation.where('plancheId').equals(plancheId).modify(p => {
    const suite = { ...(p.intercultures ?? {}) }
    if (cle) suite[annee] = cle
    else delete suite[annee]
    p.intercultures = suite
  })
}

export const supprimerPlanDe = plancheId => db.planRotation.where('plancheId').equals(plancheId).delete()
