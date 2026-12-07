// Catalogue des engrais verts proposés en interculture (CDC F1.6, §5 Fiabilité ; #17).
//
// Espèces de la RHS (dates britanniques, marquées `repere: 'britannique'`) et de la SNHF
// (dates françaises, prioritaires quand elles existent). Chaque valeur porte sa source ;
// `groupeRotation` n'existe que pour les familles que les sources font entrer dans la
// rotation (choux, légumineuses).
import DONNEES from '../data/engrais-verts.json'
import SOURCES from '../data/sources.json'

const GROUPES_SUIVIS = ['choux', 'legumineuses']
const texte = t => typeof t === 'string' && t.trim() !== ''

function validerEspece(e, ids) {
  const raisons = []
  const sourcee = (champ, nom) => {
    if (!champ) return
    if (!texte(champ.valeur) && !texte(champ.texte)) raisons.push(`${nom} sans valeur`)
    if (!ids.has(champ.source)) raisons.push(`source inconnue « ${champ.source} » (${nom})`)
  }
  if (!texte(e?.cle)) raisons.push('identifiant (cle) manquant')
  if (!texte(e?.nom)) raisons.push('nom manquant')
  if (!e?.famille) raisons.push('famille manquante')
  if (!e?.semis) raisons.push('semis manquant')
  sourcee(e?.famille, 'famille')
  sourcee(e?.semis, 'semis')
  sourcee(e?.latin, 'nom latin')
  sourcee(e?.enPlace, 'durée en place')
  sourcee(e?.groupeRotation, 'groupe')
  for (const h of e?.hiver ?? []) sourcee(h, 'hiver')
  for (const r of e?.remarques ?? []) sourcee(r, 'remarque')
  if (e?.groupeRotation && !GROUPES_SUIVIS.includes(e.groupeRotation.valeur)) {
    raisons.push(`groupe de rotation inconnu « ${e.groupeRotation.valeur} »`)
  }
  return raisons
}

/** Lit le jeu livré : { especes acceptées, regles, refuses: [{ cle, raisons }] }. */
export function chargerEngraisVerts(donnees = DONNEES, sources = SOURCES) {
  const ids = new Set(sources.sources.map(s => s.id))
  const especes = []
  const refuses = []
  for (const e of donnees.especes ?? []) {
    const raisons = validerEspece(e, ids)
    if (raisons.length) refuses.push({ cle: e?.cle ?? null, raisons })
    else especes.push(e)
  }
  const regles = (donnees.regles ?? []).filter(r => texte(r?.texte) && ids.has(r.source))
  return { especes, regles, refuses }
}

const charge = chargerEngraisVerts()
export const ENGRAIS_VERTS = charge.especes
export const REGLES_ENGRAIS_VERTS = charge.regles

export const engraisVert = cle => ENGRAIS_VERTS.find(e => e.cle === cle) ?? null

export const formaterSemis = s => (s.repere === 'britannique' ? `${s.texte} (repère britannique)` : s.texte)
