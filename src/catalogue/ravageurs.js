// Fiches ravageurs, maladies et auxiliaires (CDC F1.9, §5 Fiabilité ; #19).
//
// Les fiches vivent dans src/data/ravageurs.json, séparées du code. Chacune porte sa
// source et la page lue (`page`, ajoutée à l'adresse de la source) ; chaque méthode porte
// son niveau de preuve. Une fiche incomplète est refusée.
//
// Un ravageur ou une maladie cite les plantes du catalogue touchées (`plantes`, par `cle`),
// avec `largeSpectre` quand la source dit qu'il s'attaque à beaucoup de cultures. Un
// auxiliaire cite les ravageurs qu'il combat (`contre`, par `cle`) : le lien auxiliaire →
// plante s'en déduit. En base (table `ravageurs`), les plantes sont par identifiant.
import RAVAGEURS from '../data/ravageurs.json'
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'

export const CATEGORIES = { ravageur: 'Ravageur', maladie: 'Maladie', auxiliaire: 'Auxiliaire' }

const texte = t => typeof t === 'string' && t.trim() !== ''
const liste = l => Array.isArray(l) && l.length > 0

/** Raisons du refus d'une fiche ([] si elle est acceptée). */
export function validerFiche(f, idsSources, clesPlantes, clesRavageurs) {
  const raisons = []
  if (!texte(f?.cle)) raisons.push('identifiant (cle) manquant')
  if (!CATEGORIES[f?.categorie]) raisons.push(`catégorie inconnue « ${f?.categorie} »`)
  if (!texte(f?.nom)) raisons.push('nom manquant')
  if (!f?.source) raisons.push('source manquante')
  else if (!idsSources.has(f.source)) raisons.push(`source inconnue « ${f.source} »`)
  if (!texte(f?.page)) raisons.push('page de la source manquante')
  if (!liste(f?.reconnaitre)) raisons.push('signes de reconnaissance manquants')
  // Pas de méthode : seulement si la fiche dit que la source n'en donne pas
  if (!Array.isArray(f?.methodes) || (!f.methodes.length && !texte(f.sansMethode))) raisons.push('aucune méthode')
  for (const m of f?.methodes ?? []) {
    if (!texte(m?.texte)) raisons.push('méthode sans texte')
    if (!SOURCES.niveaux[m?.niveau]) raisons.push(`méthode sans niveau de preuve connu « ${m?.niveau} »`)
  }
  if (f?.categorie === 'auxiliaire') {
    if (!texte(f.mange)) raisons.push('ce qu\'il mange (mange) manquant')
    if (!Array.isArray(f.contre)) raisons.push('ravageurs combattus (contre) manquants')
    for (const r of f.contre ?? []) if (!clesRavageurs.has(r)) raisons.push(`ravageur inconnu « ${r} »`)
  } else {
    if (!liste(f?.plantes) && !f?.largeSpectre) raisons.push('aucune plante touchée')
    for (const p of f?.plantes ?? []) if (!clesPlantes.has(p)) raisons.push(`plante inconnue « ${p} »`)
  }
  return raisons
}

/** Lit le jeu livré : { fiches acceptées, refusees: [{ cle, raisons }] }. */
export function chargerRavageurs(donnees = RAVAGEURS, sources = SOURCES, plantes = PLANTES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const cles = new Set(plantes.plantes.map(p => p.cle))
  const ravageurs = new Set((donnees.fiches ?? []).filter(f => f.categorie !== 'auxiliaire').map(f => f.cle))
  const fiches = []
  const refusees = []
  const vues = new Set()
  for (const f of donnees.fiches ?? []) {
    const raisons = validerFiche(f, ids, cles, ravageurs)
    if (!raisons.length && vues.has(f.cle)) raisons.push(`identifiant « ${f.cle} » en double`)
    if (raisons.length) { refusees.push({ cle: f?.cle ?? null, raisons }); continue }
    vues.add(f.cle)
    fiches.push(f)
  }
  return { fiches, refusees }
}

let livrees = null
/** Jeu livré, validé une seule fois. */
export function ravageursLivres() {
  livrees ??= chargerRavageurs()
  return livrees
}

/** Adresse de la page lue pour une fiche (lien de citation, jamais appelé). */
export function urlFiche(f) {
  const s = SOURCES.sources.find(s => s.id === f.source)
  return s ? `${s.url}${f.page ?? ''}` : null
}

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')

/**
 * Depuis une plante : { menaces (fiches qui la citent), largeSpectre (fiches qui touchent
 * beaucoup de cultures sans la citer), auxiliaires: [{ fiche, contre: [noms] }] (ceux qui
 * combattent l'une des deux) }.
 */
export function santeDeLaPlante(planteId, fiches) {
  const nuisibles = fiches.filter(f => f.categorie !== 'auxiliaire').sort(parNom)
  const menaces = nuisibles.filter(f => f.planteIds?.includes(planteId))
  const largeSpectre = nuisibles.filter(f => f.largeSpectre && !f.planteIds?.includes(planteId))
  const noms = new Map([...menaces, ...largeSpectre].map(f => [f.cle, f.nom]))
  const auxiliaires = fiches
    .filter(f => f.categorie === 'auxiliaire')
    .sort(parNom)
    .map(fiche => ({ fiche, contre: (fiche.contre ?? []).map(c => noms.get(c)).filter(Boolean) }))
    .filter(a => a.contre.length > 0)
  return { menaces, largeSpectre, auxiliaires }
}

// ─── synchronisation avec la base ────────────────────────────────────────────
function ligne({ plantes, ...f }, ids) {
  return { ...f, planteIds: (plantes ?? []).map(c => ids.get(c)).filter(id => id !== undefined) }
}

const comparable = l => JSON.stringify(Object.keys(l).filter(k => k !== 'id').sort().map(k => [k, l[k]]))

/** Accorde la base au jeu livré : ajoute les fiches absentes, met à jour les changées. */
export async function synchroniserRavageurs(base, entrees = ravageursLivres().fiches) {
  let ajoutees = 0
  let misesAJour = 0
  await base.transaction('rw', base.plantes, base.ravageurs, async () => {
    const ids = new Map()
    await base.plantes.each(p => { if (p.cle && !ids.has(p.cle)) ids.set(p.cle, p.id) })
    for (const f of entrees) {
      const nouvelle = ligne(f, ids)
      const existante = await base.ravageurs.where('cle').equals(f.cle).first()
      if (!existante) {
        await base.ravageurs.add(nouvelle)
        ajoutees++
      } else if (comparable(existante) !== comparable(nouvelle)) {
        await base.ravageurs.put({ ...nouvelle, id: existante.id })
        misesAJour++
      }
    }
  })
  return { ajoutees, misesAJour }
}
