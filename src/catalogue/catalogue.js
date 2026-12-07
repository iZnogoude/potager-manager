// Catalogue de plantes sourcé (CDC F1.2, §5 Fiabilité, Contenu ouvert, Licences).
//
// Le jeu de départ vit dans src/data/plantes.json, séparé du code : un jardinier peut
// corriger une fiche par une simple pull request. Chaque valeur est un objet qui porte
// son `source` (identifiant d'une entrée de src/data/sources.json, qui donne le niveau de
// preuve). Une fiche dont une valeur n'a pas de source connue est refusée au chargement.
// Une valeur que la source ne donne pas est absente : c'est une lacune, jamais devinée.
//
// En base, chaque plante porte `origine` : 'catalogue' (fiche livrée, identifiée par sa
// `cle`) ou 'jardinier' (plante ajoutée par l'utilisateur). Une fiche du catalogue que le
// jardinier corrige devient `modifie: true` et n'est plus mise à jour par le catalogue ;
// une fiche retirée (`retiree: true`) reste en base et n'est pas remise.
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'

/** Champs d'une fiche qui portent une valeur sourcée. */
export const CHAMPS_SOURCES = [
  'nomScientifique', 'famille', 'groupeRotation', 'frileuse', 'rusticite', 'germination',
  'semisAbri', 'miseEnPlace', 'espacementCm', 'profondeurCm', 'leveeJours', 'recolteJours', 'kc',
]

/** Source attribuée à une valeur saisie par le jardinier. */
export const SOURCE_JARDINIER = 'jardinier'

const SOURCE_JARDINIER_FICHE = {
  id: SOURCE_JARDINIER,
  titre: 'Votre saisie',
  niveau: 'non-source',
}
export const NIVEAU_NON_SOURCE = { libelle: 'Non sourcé', sens: 'Valeur saisie dans l\'application, sans source vérifiée.' }

export const SOURCES_PAR_ID = new Map(SOURCES.sources.map(s => [s.id, s]))
export const NIVEAUX = SOURCES.niveaux

/** Fiche de la source d'une valeur (ou celle de « votre saisie »). */
export function sourceDe(id) {
  if (id === SOURCE_JARDINIER) return SOURCE_JARDINIER_FICHE
  return SOURCES_PAR_ID.get(id) ?? null
}

/** Niveau de preuve d'une source : { libelle, sens }. */
export function niveauDe(id) {
  const s = sourceDe(id)
  if (!s) return null
  return s.niveau === 'non-source' ? NIVEAU_NON_SOURCE : NIVEAUX[s.niveau] ?? null
}

/** Raisons du refus d'une fiche ([] si elle est acceptée). */
export function validerPlante(p, idsSources) {
  const raisons = []
  if (typeof p?.cle !== 'string' || !p.cle.trim()) raisons.push('identifiant (cle) manquant')
  if (typeof p?.nom !== 'string' || !p.nom.trim()) raisons.push('nom manquant')
  for (const champ of CHAMPS_SOURCES) {
    const v = p?.[champ]
    if (v === undefined || v === null) continue
    if (typeof v !== 'object' || !v.source) raisons.push(`${champ} : valeur sans source`)
    else if (!idsSources.has(v.source)) raisons.push(`${champ} : source inconnue « ${v.source} »`)
  }
  return raisons
}

/** Lit le catalogue livré : { plantes acceptées, refusees: [{ cle, raisons }] }. */
export function chargerCatalogue(donnees = PLANTES, sources = SOURCES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const plantes = []
  const refusees = []
  const vues = new Set()
  for (const p of donnees.plantes ?? []) {
    const raisons = validerPlante(p, ids)
    if (!raisons.length && vues.has(p.cle)) raisons.push(`identifiant « ${p.cle} » en double`)
    if (raisons.length) { refusees.push({ cle: p?.cle ?? null, raisons }); continue }
    vues.add(p.cle)
    plantes.push(p)
  }
  return { plantes, refusees }
}

let catalogueLivre = null
/** Catalogue livré, validé une seule fois. */
export function catalogue() {
  catalogueLivre ??= chargerCatalogue()
  return catalogueLivre
}

const CHAMPS_FICHE = ['nom', ...CHAMPS_SOURCES]

/** Contenu d'une ligne de base tiré d'une fiche du catalogue. */
function contenuFiche(fiche) {
  const c = { cle: fiche.cle }
  for (const champ of CHAMPS_FICHE) if (fiche[champ] !== undefined) c[champ] = structuredClone(fiche[champ])
  return c
}

/** Ligne complète d'une fiche du catalogue (sans identifiant de base). */
export function ligneCatalogue(fiche) {
  return { ...contenuFiche(fiche), origine: 'catalogue', modifie: false }
}

const memeContenu = (ligne, fiche) => CHAMPS_FICHE.every(ch => JSON.stringify(ligne[ch]) === JSON.stringify(fiche[ch]))

/**
 * Accorde la base au catalogue : ajoute les fiches absentes, met à jour les fiches du
 * catalogue que le jardinier n'a pas corrigées. Ne touche ni aux fiches corrigées, ni
 * aux plantes du jardinier, ni aux fiches retirées (qui ne sont pas remises).
 */
export async function synchroniserCatalogue(base, fiches = catalogue().plantes) {
  let ajoutees = 0
  let misesAJour = 0
  await base.transaction('rw', base.plantes, async () => {
    for (const fiche of fiches) {
      const ligne = await base.plantes.where('cle').equals(fiche.cle).first()
      if (!ligne) {
        await base.plantes.add(ligneCatalogue(fiche))
        ajoutees++
      } else if (ligne.origine === 'catalogue' && !ligne.modifie && !memeContenu(ligne, fiche)) {
        const nouvelle = { ...ligneCatalogue(fiche), id: ligne.id }
        if (ligne.retiree) nouvelle.retiree = true
        await base.plantes.put(nouvelle)
        misesAJour++
      }
    }
  })
  return { ajoutees, misesAJour }
}

/**
 * Corrige une plante : chaque valeur sourcée saisie reçoit la source « jardinier »
 * (null supprime la valeur), et une fiche du catalogue devient « modifiée ».
 */
export async function corrigerPlante(base, id, changements) {
  const ligne = await base.plantes.get(id)
  if (!ligne) throw new Error(`Plante ${id} introuvable.`)
  const nouvelle = { ...ligne }
  for (const [champ, valeur] of Object.entries(changements)) {
    if (valeur === null || valeur === undefined) delete nouvelle[champ]
    else if (CHAMPS_SOURCES.includes(champ)) nouvelle[champ] = { ...valeur, source: SOURCE_JARDINIER }
    else nouvelle[champ] = valeur
  }
  if (nouvelle.origine === 'catalogue') nouvelle.modifie = true
  await base.plantes.put(nouvelle)
  return nouvelle
}

/** Remet une fiche du catalogue telle que livrée (annule les corrections du jardinier). */
export async function retablirPlante(base, id, fiches = catalogue().plantes) {
  const ligne = await base.plantes.get(id)
  const fiche = fiches.find(f => f.cle === ligne?.cle)
  if (!fiche) throw new Error('Cette plante n\'a pas de fiche dans le catalogue.')
  await base.plantes.put({ ...ligneCatalogue(fiche), id })
}

// ─── migration du schéma 2 ───────────────────────────────────────────────────
/** Anciennes plantes de départ (schéma 1, sans source) qui ont une fiche sourcée. */
export const ANCIENNES_PLANTES = {
  'Tomate': 'tomate',
  'Carotte Chantenay': 'carotte',
  'Courgette': 'courgette',
  'Haricot vert': 'haricot-vert',
  'Laitue': 'laitue',
  'Basilic': 'basilic',
  'Poireau': 'poireau',
  'Chou kale': 'chou-frise',
}

/**
 * Transforme une ligne `plantes` du schéma 1. Une ancienne plante de départ (reconnue à
 * son nom et à ses champs de mois `semisDebut`) qui a une fiche sourcée est remplacée par
 * cette fiche, en gardant son identifiant ; toute autre plante est gardée telle quelle,
 * comme plante du jardinier (ses valeurs, sans source, s'affichent comme telles).
 */
export function migrerPlanteV2(p, fiches = catalogue().plantes) {
  const cle = Object.hasOwn(p, 'semisDebut') ? ANCIENNES_PLANTES[p.nom] : undefined
  const fiche = cle && fiches.find(f => f.cle === cle)
  if (fiche) return { ...ligneCatalogue(fiche), id: p.id }
  return { ...p, origine: 'jardinier' }
}
