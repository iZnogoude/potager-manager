// Associations de plantes sourcées (CDC F1.4, §5 Fiabilité ; #10).
//
// Le jeu de départ vit dans src/data/associations.json, séparé du code. Chaque entrée
// relie deux groupes de plantes du catalogue (par leur `cle`), avec une relation, un
// mécanisme (facultatif : beaucoup de sources n'en donnent pas), un niveau de preuve,
// l'affirmation telle qu'elle circule, ce que la source montre vraiment (`constat`), le
// mythe à écarter s'il y en a un, et sa source. Une entrée incomplète est refusée.
//
// En base, les plantes sont désignées par identifiant : `plantes1Ids`, `plantes2Ids`, et
// `planteIds` (les deux réunis, indexé) pour filtrer par plante. `origine` vaut
// 'catalogue' (entrée livrée, identifiée par sa `cle`) ou 'jardinier'.
import ASSOCIATIONS from '../data/associations.json'
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'
import { planchesVoisines } from '../cultures.js'

/** Mécanismes du CDC (F1.4), plus l'action sur les nématodes du sol. */
export const MECANISMES = {
  piege: 'plante piège',
  auxiliaires: 'attraction d\'auxiliaires',
  'couvre-sol': 'couvre-sol',
  support: 'support (tuteur)',
  azote: 'fixation d\'azote',
  allelopathie: 'allélopathie',
  odeur: 'odeur',
  nematodes: 'action sur les nématodes du sol',
}

export const RELATIONS = {
  favorable: 'Favorable',
  defavorable: 'Défavorable',
  'culture-prealable': 'Culture préalable',
}

const NIVEAUX = SOURCES.niveaux
const ORDRE_NIVEAUX = ['prouve', 'reconnu', 'tradition', 'mythe']

const groupeValide = g => Array.isArray(g) && g.length > 0

/** Raisons du refus d'une entrée ([] si elle est acceptée). */
export function validerAssociation(a, idsSources, clesPlantes) {
  const raisons = []
  if (typeof a?.cle !== 'string' || !a.cle.trim()) raisons.push('identifiant (cle) manquant')
  for (const champ of ['plantes1', 'plantes2']) {
    if (!groupeValide(a?.[champ])) { raisons.push(`${champ} : aucune plante`); continue }
    for (const p of a[champ]) if (!clesPlantes.has(p)) raisons.push(`${champ} : plante inconnue « ${p} »`)
  }
  if (!RELATIONS[a?.relation]) raisons.push(`relation inconnue « ${a?.relation} »`)
  if (a?.mecanisme !== undefined && !MECANISMES[a.mecanisme]) raisons.push(`mécanisme inconnu « ${a.mecanisme} »`)
  if (!NIVEAUX[a?.niveau]) raisons.push(`niveau de preuve inconnu « ${a?.niveau} »`)
  if (typeof a?.affirmation !== 'string' || !a.affirmation.trim()) raisons.push('affirmation manquante')
  if (!a?.source) raisons.push('source manquante')
  else if (!idsSources.has(a.source)) raisons.push(`source inconnue « ${a.source} »`)
  return raisons
}

/** Lit le jeu livré : { associations acceptées, refusees: [{ cle, raisons }] }. */
export function chargerAssociations(donnees = ASSOCIATIONS, sources = SOURCES, plantes = PLANTES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const cles = new Set(plantes.plantes.map(p => p.cle))
  const associations = []
  const refusees = []
  const vues = new Set()
  for (const a of donnees.associations ?? []) {
    const raisons = validerAssociation(a, ids, cles)
    if (!raisons.length && vues.has(a.cle)) raisons.push(`identifiant « ${a.cle} » en double`)
    if (raisons.length) { refusees.push({ cle: a?.cle ?? null, raisons }); continue }
    vues.add(a.cle)
    associations.push(a)
  }
  return { associations, refusees }
}

let livrees = null
/** Jeu livré, validé une seule fois. */
export function associationsLivrees() {
  livrees ??= chargerAssociations()
  return livrees
}

// ─── formulation ─────────────────────────────────────────────────────────────
const minuscule = t => t.charAt(0).toLowerCase() + t.slice(1)

/**
 * La phrase à afficher. Une tradition n'est jamais énoncée comme un fait : elle est
 * précédée de « Selon la tradition (non démontré) ». Une ancienne association sans
 * source est donnée comme non sourcée.
 */
export function formulation(a) {
  if (!a.niveau) return `Non sourcé : ${minuscule(a.raison || 'association sans explication.')}`
  if (a.niveau === 'tradition') return `Selon la tradition (non démontré) : ${minuscule(a.affirmation)}`
  if (a.niveau === 'mythe') return `Mythe : ${minuscule(a.affirmation)}`
  return a.affirmation
}

const rang = a => (a.niveau ? ORDRE_NIVEAUX.indexOf(a.niveau) : ORDRE_NIVEAUX.length)

/** Études et organismes d'abord, puis traditions, mythes, et associations non sourcées. */
export function trierAssociations(liste) {
  return [...liste].sort((a, b) => rang(a) - rang(b))
}

// ─── alerte à l'installation d'une culture ───────────────────────────────────
// Une association déclenche une alerte si elle est défavorable (ou « mauvaise » pour une
// ancienne saisie du jardinier). Un mythe n'alerte jamais.
const defavorable = a => a.niveau !== 'mythe' && (a.relation === 'defavorable' || a.type === 'mauvaise')

const oppose = (a, ps, qs) => {
  const cite = (liste, ids) => ids.some(id => liste?.includes(id))
  return (cite(a.plantes1Ids, ps) && cite(a.plantes2Ids, qs)) || (cite(a.plantes2Ids, ps) && cite(a.plantes1Ids, qs))
}

// Identifiants qui désignent la même fiche : une base peut contenir deux fois une plante
// du catalogue (#48), et les associations n'en citent qu'une.
function memeFiche(plantes, id) {
  const cle = plantes.find(p => p.id === id)?.cle
  return cle ? plantes.filter(p => p.cle === cle).map(p => p.id) : [id]
}

/**
 * Alertes pour la plante `planteId` installée dans la planche `plancheId` à la saison
 * `saison`, face aux cultures de la même saison dans cette planche et ses voisines.
 * Renvoie [{ association, autrePlanteId, planche, voisine }], preuves solides d'abord.
 */
export function alertesAssociation({ planteId, plancheId, saison, planches, cultures, associations, distanceCm, plantes = [] }) {
  const ici = planches.find(p => p.id === plancheId)
  if (!ici) return []
  const proches = [ici, ...planchesVoisines(ici, planches, distanceCm)]
  const contraires = trierAssociations(associations.filter(defavorable))
  const choisies = memeFiche(plantes, planteId)
  const alertes = []
  const vues = new Set()
  for (const a of contraires) {
    for (const planche of proches) {
      for (const c of cultures) {
        if (c.plancheId !== planche.id || c.saison !== saison || !oppose(a, choisies, memeFiche(plantes, c.planteId))) continue
        const cle = `${a.id}:${planche.id}:${c.planteId}`
        if (vues.has(cle)) continue
        vues.add(cle)
        alertes.push({ association: a, autrePlanteId: c.planteId, planche, voisine: planche.id !== ici.id })
      }
    }
  }
  return alertes
}

// ─── synchronisation avec la base ────────────────────────────────────────────
const CHAMPS = ['relation', 'mecanisme', 'niveau', 'affirmation', 'constat', 'mythe', 'note', 'source']

async function idsDesPlantes(base) {
  const ids = new Map()
  await base.plantes.each(p => { if (p.cle) ids.set(p.cle, p.id) })
  return ids
}

function ligneAssociation(a, ids) {
  const plantes1Ids = a.plantes1.map(c => ids.get(c)).filter(id => id !== undefined)
  const plantes2Ids = a.plantes2.map(c => ids.get(c)).filter(id => id !== undefined)
  const ligne = { cle: a.cle, origine: 'catalogue', plantes1Ids, plantes2Ids, planteIds: [...new Set([...plantes1Ids, ...plantes2Ids])] }
  for (const ch of CHAMPS) if (a[ch] !== undefined) ligne[ch] = a[ch]
  return ligne
}

const comparable = l => JSON.stringify({ ...l, id: undefined })

/**
 * Accorde la base au jeu livré : ajoute les associations absentes, met à jour celles qui
 * ont changé. Une plante supprimée par le jardinier est omise ; une association dont un
 * côté n'a plus aucune plante n'est pas ajoutée. Les associations du jardinier ne sont
 * pas touchées.
 */
export async function synchroniserAssociations(base, entrees = associationsLivrees().associations) {
  let ajoutees = 0
  let misesAJour = 0
  await base.transaction('rw', base.plantes, base.associations, async () => {
    const ids = await idsDesPlantes(base)
    for (const a of entrees) {
      const nouvelle = ligneAssociation(a, ids)
      const existante = await base.associations.where('cle').equals(a.cle).first()
      const complete = nouvelle.plantes1Ids.length > 0 && nouvelle.plantes2Ids.length > 0
      if (!existante) {
        if (!complete) continue
        await base.associations.add(nouvelle)
        ajoutees++
      } else if (existante.origine === 'catalogue' && comparable(existante) !== comparable(nouvelle)) {
        await base.associations.put({ ...nouvelle, id: existante.id })
        misesAJour++
      }
    }
  })
  return { ajoutees, misesAJour }
}

// ─── migration du schéma 3 ───────────────────────────────────────────────────
/** Les 6 associations de départ du schéma 1, sans source, référencées par nom. */
export const ANCIENNES_ASSOCIATIONS = [
  { plante1: 'Tomate', plante2: 'Basilic', type: 'bonne', raison: 'Le basilic repousse les pucerons et améliore le goût des tomates' },
  { plante1: 'Tomate', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'La carotte allège le sol autour des tomates' },
  { plante1: 'Tomate', plante2: 'Fenouil', type: 'mauvaise', raison: 'Le fenouil inhibe la croissance des tomates' },
  { plante1: 'Haricot vert', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'Association classique, se complètent bien' },
  { plante1: 'Haricot vert', plante2: 'Oignon', type: 'mauvaise', raison: "L'oignon inhibe la croissance des haricots" },
  { plante1: 'Laitue', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'La laitue utilise l\'espace entre les carottes' },
]
const EMPREINTES = new Set(ANCIENNES_ASSOCIATIONS.map(a => JSON.stringify(a)))

/**
 * Transforme une ligne `associations` du schéma 2. Une association de départ restée
 * intacte est supprimée (null) : le jeu sourcé la remplace. Toute autre est gardée comme
 * association du jardinier, avec les identifiants des plantes trouvées par leur nom
 * (`idsParNom` : nom → identifiant).
 */
export function migrerAssociationsV3(a, idsParNom) {
  if (EMPREINTES.has(JSON.stringify({ ...a, id: undefined }))) return null
  const plantes1Ids = idsParNom.has(a.plante1) ? [idsParNom.get(a.plante1)] : []
  const plantes2Ids = idsParNom.has(a.plante2) ? [idsParNom.get(a.plante2)] : []
  return { ...a, origine: 'jardinier', plantes1Ids, plantes2Ids, planteIds: [...new Set([...plantes1Ids, ...plantes2Ids])] }
}

/** Fonction `upgrade` Dexie du schéma 3. */
export async function upgradeV3(tx) {
  const idsParNom = new Map()
  await tx.table('plantes').each(p => { if (!idsParNom.has(p.nom)) idsParNom.set(p.nom, p.id) })
  await tx.table('associations').toCollection().modify((a, ref) => {
    const migree = migrerAssociationsV3(a, idsParNom)
    if (migree === null) delete ref.value
    else ref.value = migree
  })
}
