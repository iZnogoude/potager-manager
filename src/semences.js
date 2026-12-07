// Grainothèque (CDC F2.7) : lots de semences et alerte de péremption.
// Table `semences` : { planteId, variete, provenance, annee (ou null), quantite, unite }.
// Les durées de conservation viennent de src/data/semences.json (CSU) : une plante sans
// durée sourcée ne déclenche jamais d'alerte.
import CONSERVATION from './data/semences.json'
import { BORNES, lireNombre } from './saisie.js'

export const UNITES_SEMENCE = { graines: 'graines', g: 'g', sachets: 'sachet(s)' }
export const SOURCE_CONSERVATION = CONSERVATION.source

export const dureeConservation = plante => CONSERVATION.annees[plante?.cle] ?? null

/** Alerte d'un lot pour l'année en cours : { niveau: 'derniere' | 'depassee', message } ou null. */
export function etatSemence(lot, plante, anneeCourante = new Date().getFullYear()) {
  const duree = dureeConservation(plante)
  if (!duree || !lot.annee) return null
  const age = anneeCourante - lot.annee
  if (age < duree) return null
  const repere = `environ ${duree} an${duree > 1 ? 's' : ''}`
  return age === duree
    ? { niveau: 'derniere', message: `Dernière année de conservation (${repere}).` }
    : { niveau: 'depassee', message: `Trop anciennes : conservation d’${repere}, ces graines ont ${age} ans.` }
}

/** Contrôle la saisie d'un lot (champs texte du formulaire). */
export function lireSemence(saisie, anneeCourante = new Date().getFullYear()) {
  const planteId = Number(saisie.planteId) || null
  if (!planteId) return { ok: false, message: 'Plante : choisir une plante.' }
  const annee = lireNombre(saisie.annee, { ...BORNES.saison, libelle: 'Année des graines', max: anneeCourante }, { optionnel: true, entier: true })
  if (!annee.ok) return annee
  const quantite = lireNombre(saisie.quantite, BORNES.quantiteSemence, { optionnel: true })
  if (!quantite.ok) return quantite
  return {
    ok: true,
    valeur: {
      planteId,
      variete: (saisie.variete ?? '').trim(),
      provenance: (saisie.provenance ?? '').trim(),
      annee: annee.valeur,
      quantite: quantite.valeur,
      unite: quantite.valeur === null ? null : (UNITES_SEMENCE[saisie.unite] ? saisie.unite : 'graines'),
    },
  }
}
