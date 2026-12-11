// Journal daté par planche (CDC F1.10) et bilan des récoltes.
//
// Table `journal` : { plancheId, type, date ('AAAA-MM-JJ'), planteId (ou null),
// quantite et unite (récoltes seulement, sinon null), note (texte, éventuellement vide) }.
// Retirer une planche garde ses entrées : le bilan des récoltes reste juste.
import { BORNES, lireNombre } from './saisie.js'

export const TYPES = {
  semis: 'Semé', plantation: 'Planté', recolte: 'Récolté', arrosage: 'Arrosé',
  paillage: 'Paillé', compost: 'Composté', traitement: 'Traité', observation: 'Observation',
}
export const UNITES = { kg: 'kg', piece: 'pièce(s)' }
const AVEC_PLANTE = ['semis', 'plantation', 'recolte']

/** Date du jour, 'AAAA-MM-JJ', à l'heure locale. */
export function aujourdhui(d = new Date()) {
  const deux = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

const refus = message => ({ ok: false, message })

/** Contrôle la saisie d'une entrée (champs texte du formulaire). */
export function lireEntree(saisie, jour = aujourdhui()) {
  const { type, date } = saisie
  if (!TYPES[type]) return refus('Action : choisir une action.')
  if (!date) return refus('Date : saisir la date.')
  if (date > jour) return refus('Date : le journal note ce qui est fait, pas une date à venir.')
  const planteId = saisie.planteId ? Number(saisie.planteId) : null
  if (AVEC_PLANTE.includes(type) && !planteId) return refus('Plante : choisir une plante.')
  const note = (saisie.note ?? '').trim()
  if (type === 'observation' && !note) return refus('Note : écrire l\'observation.')

  let quantite = null, unite = null
  if (type === 'recolte') {
    unite = UNITES[saisie.unite] ? saisie.unite : 'kg'
    const r = lireNombre(saisie.quantite, { ...BORNES.quantiteRecolte, unite: UNITES[unite] }, { entier: unite === 'piece' })
    if (!r.ok) return r
    quantite = r.valeur
  }
  return { ok: true, valeur: { type, date, planteId, quantite, unite, note } }
}

/**
 * Cumul des récoltes par saison (année de la date) puis par plante, saisons récentes
 * d'abord : [{ saison, cultures: [{ planteId, recoltes, totaux: { kg?, piece? } }] }].
 */
export function bilanRecoltes(journal) {
  const saisons = new Map()
  for (const e of journal) {
    if (e.type !== 'recolte') continue
    const saison = Number(e.date.slice(0, 4))
    if (!saisons.has(saison)) saisons.set(saison, new Map())
    const plantes = saisons.get(saison)
    if (!plantes.has(e.planteId)) plantes.set(e.planteId, { planteId: e.planteId, recoltes: 0, totaux: {} })
    const ligne = plantes.get(e.planteId)
    ligne.recoltes++
    // arrondi au gramme : évite 0,30000000000000004
    ligne.totaux[e.unite] = Math.round(((ligne.totaux[e.unite] ?? 0) + e.quantite) * 1000) / 1000
  }
  return [...saisons].sort((a, b) => b[0] - a[0])
    .map(([saison, plantes]) => ({ saison, cultures: [...plantes.values()] }))
}

/** Date 'AAAA-MM-JJ' → 'JJ/MM/AAAA'. */
export const dateFr = iso => iso.split('-').reverse().join('/')

/** « Récolté · Tomate · 2,5 kg » : action, plante (si elle existe) et quantité d'une entrée. */
export function titreEntree(e, nomPlante) {
  const quantite = e.quantite ? `${String(e.quantite).replace('.', ',')} ${UNITES[e.unite]}` : ''
  return [TYPES[e.type], nomPlante(e.planteId), quantite].filter(Boolean).join(' · ')
}
