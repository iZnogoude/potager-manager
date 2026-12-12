// Fiches fruitiers, petits fruits et aromatiques vivaces (CDC F2.9 ; #36).
//
// Les fiches vivent dans src/data/fruitiers.json, séparées du code. Ce sont des données de
// référence en lecture seule : rien n'est copié en base, donc pas de migration. Chaque
// valeur (espacement, taille, récolte, à savoir) porte sa source, donc son niveau de
// preuve ; une valeur d'une source qui contredit les autres porte `divergent`. Une rubrique
// vide est permise seulement si la fiche nomme la lacune. Une fiche incomplète est refusée.
//
// Un arbre du plan est relié à sa fiche par son essence (texte libre) : voir
// ficheDeLEssence. Le porte-greffe n'est pas saisi (décision du 2026-12-12) : la fiche
// montre toutes les plages.
import FRUITIERS from '../data/fruitiers.json'
import SOURCES from '../data/sources.json'

export const GROUPES = {
  arbre: 'Arbres fruitiers',
  'petit-fruit': 'Petits fruits',
  aromatique: 'Aromatiques et légumes vivaces',
}
export const RUBRIQUES = { espacement: 'Espacement', taille: 'Taille', recolte: 'Récolte', aSavoir: 'À savoir' }
const OBLIGATOIRES = ['espacement', 'taille', 'recolte']

// Sources faites de plusieurs pages : la fiche donne la page lue (`pages[id]`).
const COLLECTIONS = new Set(['rhs-fruits'])

const texte = t => typeof t === 'string' && t.trim() !== ''
const plage = p => p && Number.isFinite(p.min) && Number.isFinite(p.max) && p.min > 0 && p.min <= p.max
// Hauteur « plus de 4,5 m » : max à null.
const plageOuverte = p => plage(p) || (p && Number.isFinite(p.min) && p.min > 0 && p.max === null)

function validerValeur(v, idsSources, f, raisons) {
  if (!texte(v?.texte)) raisons.push('valeur sans texte')
  if (!v?.source) raisons.push(`valeur sans source (« ${v?.texte ?? ''} »)`)
  else if (!idsSources.has(v.source)) raisons.push(`source inconnue « ${v.source} »`)
  else if (COLLECTIONS.has(v.source) && !texte(v.page ?? f?.pages?.[v.source])) raisons.push(`page lue manquante pour « ${v.source} »`)
}

/** Raisons du refus d'une fiche ([] si elle est acceptée). */
export function validerFiche(f, idsSources) {
  const raisons = []
  if (!texte(f?.cle)) raisons.push('identifiant (cle) manquant')
  if (!texte(f?.nom)) raisons.push('nom manquant')
  if (!GROUPES[f?.groupe]) raisons.push(`groupe inconnu « ${f?.groupe} »`)
  if (!Array.isArray(f?.mots) || !f.mots.some(texte)) raisons.push('mots de reconnaissance (mots) manquants')
  const lacunes = Array.isArray(f?.lacunes) && f.lacunes.some(texte)
  for (const r of OBLIGATOIRES) {
    if (!Array.isArray(f?.[r]) || (!f[r].length && !lacunes)) raisons.push(`rubrique ${r} vide sans lacune nommée`)
  }
  for (const r of Object.keys(RUBRIQUES)) for (const v of f?.[r] ?? []) validerValeur(v, idsSources, f, raisons)
  for (const pg of f?.porteGreffes ?? []) {
    if (!texte(pg?.nom)) raisons.push('porte-greffe sans nom')
    if (!plageOuverte(pg?.hauteurM) || !plage(pg?.entreArbresM) || (pg.entreRangsM && !plage(pg.entreRangsM))) {
      raisons.push(`porte-greffe ${pg?.nom ?? ''} : plage incohérente`)
    }
    if (!idsSources.has(pg?.source)) raisons.push(`porte-greffe ${pg?.nom ?? ''} : source inconnue`)
  }
  return raisons
}

/** Lit le jeu livré : { fiches acceptées, refusees: [{ cle, raisons }] }. */
export function chargerFruitiers(donnees = FRUITIERS, sources = SOURCES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const fiches = []
  const refusees = []
  const vues = new Set()
  for (const f of donnees.fiches ?? []) {
    const raisons = validerFiche(f, ids)
    if (!raisons.length && vues.has(f.cle)) raisons.push(`identifiant « ${f.cle} » en double`)
    if (raisons.length) { refusees.push({ cle: f?.cle ?? null, raisons }); continue }
    vues.add(f.cle)
    fiches.push(f)
  }
  return { fiches, refusees }
}

let livrees = null
/** Jeu livré, validé une seule fois. */
export function fruitiersLivres() {
  livrees ??= chargerFruitiers()
  return livrees
}

// Minuscules, sans accents, tirets et apostrophes en espaces.
const normaliser = s => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[-'’]/g, ' ').replace(/\s+/g, ' ').trim()
const singulier = mot => mot.replace(/[sx]$/, '')

/**
 * Fiche d'un arbre du plan d'après son essence, ou null. L'essence doit commencer par l'un
 * des mots de la fiche, mot entier (« Pommier Reine des reinettes », « pommiers ») ; un
 * homonyme qui en diffère (« Laurier rose » pour le laurier-sauce) n'est pas relié.
 */
export function ficheDeLEssence(essence, fiches = fruitiersLivres().fiches) {
  const mots = normaliser(essence).split(' ').filter(Boolean)
  if (!mots.length) return null
  // Le mot le plus long gagne : « groseillier à maquereau » avant « groseillier ».
  let meilleure = null
  let longueur = 0
  for (const f of fiches) {
    for (const m of f.mots) {
      const cible = normaliser(m).split(' ')
      if (cible.length > longueur && cible.length <= mots.length && cible.every((c, i) => mots[i] === c || (i === 0 && singulier(mots[0]) === c))) {
        meilleure = f
        longueur = cible.length
      }
    }
  }
  return meilleure
}

/** Adresse de la page lue pour une valeur (lien de citation, ouvert seulement au clic). */
export function urlValeur(fiche, valeur) {
  const s = SOURCES.sources.find(s => s.id === valeur.source)
  if (!s) return null
  return COLLECTIONS.has(s.id) ? `${s.url}${valeur.page ?? fiche.pages?.[s.id] ?? ''}` : s.url
}

/** « 2,4-3 m » ou « 3 m ». */
export function formaterPlage(p, unite = 'm') {
  const n = x => x.toLocaleString('fr-FR')
  if (p.max === null) return `plus de ${n(p.min)} ${unite}`
  return p.min === p.max ? `${n(p.min)} ${unite}` : `${n(p.min)}-${n(p.max)} ${unite}`
}
