// Assistant de création d'un potager (CDC F1.12, #24) : calculs purs, sans base.
//
// - Nombre de plants : l'espacement du catalogue (CSU GardenNotes #720) est « équidistant »,
//   la même distance dans le rang et entre les rangs. Sur une planche entière, grille carrée
//   ⌊longueur / e⌋ × ⌊largeur / e⌋ ; sur une surface saisie sans forme, ⌊surface / e²⌋.
// - Liste de courses : les quantités sourcées de conseilPlanche (F1.8) ; carton et bois en
//   géométrie seule (aucune source lue ne donne de recouvrement, d'épaisseur ni d'essence) ;
//   matériel d'arrosage classé selon les repères d'un modèle (F1.11), jamais un verdict sur
//   le matériel du jardinier (décision du 07/12/2026).
// Une donnée absente donne un manque nommé, jamais une valeur supposée.
import { conseilPlanche, TYPES_PLANCHE } from './planches.js'
import { calculerPressionPlanche } from './hydraulique.js'
import { TYPES_MATERIEL } from './catalogue/materiel.js'
import { TYPES_SECTEUR } from './zones.js'

const positif = v => v !== null && v !== undefined && v !== '' && Number(v) > 0

// ─── nombre de plants ────────────────────────────────────────────────────────

/**
 * Plants d'une culture : { min, max, base: 'planche' | 'surface', source } ou { manque }.
 * `seule` : la culture est la seule de la planche dans sa saison (elle prend alors toute la
 * planche si sa surface n'est pas saisie, comme pour le besoin en eau).
 */
export function plantsParCulture({ culture, planche, plantes, seule }) {
  const plante = plantes.find(p => p.id === culture.planteId)
  const e = plante?.espacementCm
  if (!positif(e?.min) || !positif(e?.max)) return { manque: 'espacement' }
  let compte, base
  if (positif(culture.surfaceM2)) {
    const cm2 = Number(culture.surfaceM2) * 10000
    compte = ecart => Math.floor(cm2 / (ecart * ecart) + 1e-9)
    base = 'surface'
  } else if (seule) {
    if (!positif(planche?.largeurCm) || !positif(planche?.longueurCm)) return { manque: 'dimensions' }
    compte = ecart => Math.floor(planche.longueurCm / ecart + 1e-9) * Math.floor(planche.largeurCm / ecart + 1e-9)
    base = 'planche'
  } else {
    return { manque: 'surface' }
  }
  // espacement le plus grand → le moins de plants
  return { min: compte(e.max), max: compte(e.min), base, source: e.source }
}

/** Cultures d'une planche pour une saison, chacune avec son nombre de plants. */
export function plantsDePlanche({ planche, cultures, plantes, saison }) {
  const ici = cultures.filter(c => c.plancheId === planche.id && c.saison === saison)
  return ici.map(culture => {
    const r = plantsParCulture({ culture, planche, plantes, seule: ici.length === 1 })
    return { culture, plante: plantes.find(p => p.id === culture.planteId) ?? null, plants: r.manque ? null : r, manque: r.manque ?? null }
  })
}

// ─── matériel d'arrosage ─────────────────────────────────────────────────────

const RANG = { fonctionne: 0, 'cuve-pleine': 1, trop: 2, insuffisant: 3 }

function statutPlage({ minBar, maxBar }, { videBar, pleineBar }) {
  const haute = pleineBar ?? videBar
  if (Number.isFinite(maxBar) && videBar > maxBar) return 'trop'
  if (minBar <= videBar) return 'fonctionne'
  if (minBar <= haute) return 'cuve-pleine'
  return 'insuffisant'
}

/**
 * Classe un type du catalogue selon une pression { videBar, pleineBar }, d'après les plages
 * de ses modèles repères : { statut, plage } ; statut 'fonctionne' (même cuve presque vide),
 * 'cuve-pleine' (seulement cuve assez pleine), 'insuffisant', 'trop' ou 'sans-plage'.
 */
export function compatibiliteMateriel(type, pression) {
  if (!type.plages?.length) return { statut: 'sans-plage', plage: null }
  const classes = type.plages.map(plage => ({ statut: statutPlage(plage, pression), plage }))
  return classes.sort((a, b) => RANG[a.statut] - RANG[b.statut])[0]
}

/** Pression d'une planche depuis ses cuves : la plus faible cuve vide, la plus forte cuve pleine. */
function pressionDePlanche(planche, { cuves, connexions, niveaux }) {
  const liees = connexions
    .filter(c => c.sourceType === 'cuve' && c.cibleType === 'planche' && c.cibleId === planche.id)
    .map(c => cuves.find(x => x.id === c.sourceId))
    .filter(Boolean)
  if (!liees.length) return { pression: null, raison: 'non-raccordee' }
  const r = liees.map(cuve => calculerPressionPlanche({ cuve, planche, niveaux }))
  const ko = r.find(x => x.statut !== 'ok')
  if (ko) return { pression: null, raison: ko.statut }
  const pleines = r.map(x => x.pleineBar)
  return {
    pression: {
      videBar: Math.min(...r.map(x => x.videBar)),
      // Une cuve de hauteur inconnue : cuve pleine non calculée
      pleineBar: pleines.every(p => p !== null) ? Math.max(...pleines) : null,
    },
    raison: null,
  }
}

// ─── liste de courses ────────────────────────────────────────────────────────

const arrondi = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d
const tradition = new Set(TYPES_PLANCHE.filter(t => t.niveau === 'tradition').map(t => t.cle))
// Liste de création : l'apport des années suivantes n'est pas un achat de départ
const HORS_COURSES = new Set(['compost-annuel'])

function ajouter(materiaux, q) {
  const deja = materiaux.find(m => m.cle === q.cle)
  if (!deja) { materiaux.push({ ...q, parts: q.parts?.map(p => ({ ...p })) }); return }
  deja.minL += q.minL
  deja.maxL += q.maxL
  if (q.parts) q.parts.forEach((p, i) => { deja.parts[i].litres += p.litres })
}

/**
 * Liste de courses de création :
 * { materiaux: [{ cle, libelle, minL, maxL, source, parts? } | { cle: 'carton'|'bois', m2, planches }],
 *   sansQuantite: [{ planche, raison: 'type' | 'tradition' | 'profondeur' | 'dimensions' }],
 *   arrosage: [{ planche, pression, raison, types: [{ type, statut, plage }], filtre }] }.
 */
export function listeCourses({ planches, cuves, connexions, niveaux }) {
  const materiaux = []
  const sansQuantite = []
  let carton = null, bois = null
  for (const p of planches) {
    if (!p.type) { sansQuantite.push({ planche: p, raison: 'type' }); continue }
    if (tradition.has(p.type)) { sansQuantite.push({ planche: p, raison: 'tradition' }); continue }
    if (!positif(p.largeurCm) || !positif(p.longueurCm)) { sansQuantite.push({ planche: p, raison: 'dimensions' }); continue }
    const conseil = conseilPlanche(p)
    if (conseil.manque) sansQuantite.push({ planche: p, raison: 'profondeur' })
    for (const q of conseil.quantites) if (!HORS_COURSES.has(q.cle)) ajouter(materiaux, q)
    const m2 = p.largeurCm * p.longueurCm / 10000
    if (p.type === 'pleine-terre') {
      carton ??= { cle: 'carton', m2: 0, planches: [], source: 'rhs-no-dig' }
      carton.m2 += m2
      carton.planches.push(p.nom)
    }
    if (p.type === 'bac' && positif(p.profondeurCm)) {
      bois ??= { cle: 'bois', m2: 0, planches: [] }
      bois.m2 += 2 * (p.largeurCm + p.longueurCm) / 100 * p.profondeurCm / 100
      bois.planches.push(p.nom)
    }
  }
  for (const g of [carton, bois]) if (g) materiaux.push({ ...g, m2: arrondi(g.m2) })

  const arrosage = planches.map(planche => {
    const { pression, raison } = pressionDePlanche(planche, { cuves, connexions, niveaux })
    const types = pression ? TYPES_MATERIEL.map(type => ({ type, ...compatibiliteMateriel(type, pression) })) : []
    const filtre = types.some(t => t.type.filtreConseille && (t.statut === 'fonctionne' || t.statut === 'cuve-pleine'))
    return { planche, pression, raison, types, filtre }
  })
  return { materiaux, sansQuantite, arrosage }
}

// ─── étapes du parcours ──────────────────────────────────────────────────────

/**
 * Étapes dans l'ordre de la conception permacole (Holmgren, principe 7 ; CDC F1.12).
 * Chaque étape : { cle, fait: boolean | null, manquants: string[] } ; l'état se lit dans
 * les données du jardin, pour qu'un jardinier déjà installé ne refasse rien.
 */
export function etapesCreation({ terrain, niveaux, secteurs, planches, diagnostics, cultures, saison }) {
  const sansZone = planches.filter(p => p.zone === null || p.zone === undefined).map(p => p.nom)
  const sansType = planches.filter(p => !p.type).map(p => p.nom)
  const sansCulture = planches
    .filter(p => !cultures.some(c => c.plancheId === p.id && c.saison === saison))
    .map(p => p.nom)
  const typesNotes = new Set(secteurs.map(s => s.type))
  return [
    { cle: 'terrain', fait: positif(terrain?.longueur) && positif(terrain?.largeur) && niveaux.length > 0, manquants: [] },
    { cle: 'observer', fait: secteurs.length > 0, manquants: TYPES_SECTEUR.map(t => t.cle).filter(c => !typesNotes.has(c)) },
    { cle: 'zones', fait: planches.length > 0 && sansZone.length === 0, manquants: sansZone },
    { cle: 'sol', fait: diagnostics.length > 0, manquants: [] },
    { cle: 'planches', fait: planches.length > 0 && sansType.length === 0, manquants: sansType },
    { cle: 'plantes', fait: planches.length > 0 && sansCulture.length === 0, manquants: sansCulture },
    { cle: 'courses', fait: null, manquants: [] },
  ]
}
