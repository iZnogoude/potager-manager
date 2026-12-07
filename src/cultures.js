// Cultures par planche (CDC F1.1) et voisinage des planches (pour l'alerte d'association).
//
// Table `cultures` : { plancheId, planteId, saison (année), dateSemis, datePlantation
// ('AAAA-MM-JJ' ou null), quantite (plants) et surfaceM2 (ou null) }.
import { db, getSetting, setSetting } from './db/database.js'
import { BORNES, lireChamps } from './saisie.js'

/** Contrôle la saisie d'une culture (champs texte du formulaire). */
export function lireCulture(saisie) {
  if (!saisie.planteId) return { ok: false, message: 'Plante : choisir une plante.' }
  const r = lireChamps({
    saison: { texte: saisie.saison, borne: BORNES.saison, entier: true },
    quantite: { texte: saisie.quantite, borne: BORNES.quantitePlants, optionnel: true, entier: true },
    surfaceM2: { texte: saisie.surfaceM2, borne: BORNES.surfaceCultureM2, optionnel: true },
  })
  if (!r.ok) return r
  const dateSemis = saisie.dateSemis || null
  const datePlantation = saisie.datePlantation || null
  if (dateSemis && datePlantation && datePlantation < dateSemis) {
    return { ok: false, message: 'La date de plantation ne peut pas précéder la date de semis.' }
  }
  const { saison, quantite, surfaceM2 } = r.valeurs
  return { ok: true, valeur: { planteId: Number(saisie.planteId), saison, dateSemis, datePlantation, quantite, surfaceM2 } }
}

// ─── voisinage ───────────────────────────────────────────────────────────────
// Réglage d'affichage, propre à chaque jardin : ce n'est pas une portée d'interaction
// démontrée entre les plantes (aucune source n'en donne).
export const DISTANCE_VOISINAGE_DEFAUT_CM = 100

export async function lireDistanceVoisinage() {
  return (await getSetting('voisinageCm')) ?? DISTANCE_VOISINAGE_DEFAUT_CM
}
export const enregistrerDistanceVoisinage = cm => setSetting('voisinageCm', cm)

const placee = p => Number.isFinite(p?.x) && Number.isFinite(p?.y)
const largeur = p => p.largeurCm || 120
const longueur = p => p.longueurCm || 300

/** Planches dont les bords sont à `distanceCm` au plus de ceux de `planche`, sur le plan. */
export function planchesVoisines(planche, planches, distanceCm) {
  if (!placee(planche)) return []
  return planches.filter(p => {
    if (p.id === planche.id || !placee(p)) return false
    const dx = Math.max(0, p.x - (planche.x + largeur(planche)), planche.x - (p.x + largeur(p)))
    const dy = Math.max(0, p.y - (planche.y + longueur(planche)), planche.y - (p.y + longueur(p)))
    return Math.hypot(dx, dy) <= distanceCm
  })
}

export const supprimerCulturesDe = plancheId => db.cultures.where('plancheId').equals(plancheId).delete()
