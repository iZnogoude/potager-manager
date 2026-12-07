// Diagnostic du sol (CDC F1.12, #23) : tests simples à faire soi-même — texture (boudin,
// bocal), pH, drainage — et ce qu'ils disent du choix de planche. Toutes les valeurs
// viennent de src/data/sol.json, sourcées ; aucune règle n'est déduite au-delà des sources
// (par exemple, rien ne relie « calcaire » à un type de planche).
import { db } from './db/database.js'
import SOL from './data/sol.json'
import { BORNES, lireChamps } from './saisie.js'

export const METHODES = SOL.methodes
export const TEXTURE = SOL.texture
export const PH = SOL.ph
export const DRAINAGE = SOL.drainage

const nombre = v => (v === null || v === undefined || v === '' ? NaN : Number(v))
const positif = v => Number.isFinite(nombre(v)) && nombre(v) > 0

const classe = cle => ({ cle, ...TEXTURE.classes[cle] })

// Table 1 de la FAO : famille (longueur du ruban) × toucher → classe
const VARIANTES = {
  limon: { rugueux: 'limon-sableux', doux: 'limon-silteux', neutre: 'limon' },
  'limon-argileux': { rugueux: 'limon-argilo-sableux', doux: 'limon-argilo-silteux', neutre: 'limon-argileux' },
  argile: { rugueux: 'argile-sableuse', doux: 'argile-silteuse', neutre: 'argile' },
}
const FAMILLES = {
  limon: { libelle: 'Famille des limons', finesse: 'moyenne' },
  'limon-argileux': { libelle: 'Famille des limons argileux', finesse: 'fine' },
  argile: { libelle: 'Famille des argiles', finesse: 'fine' },
}

/**
 * Classe de texture d'après le test du boudin { boule, ruban, rubanCm, toucher }
 * (toucher : 'rugueux' | 'doux' | 'neutre'). Renvoie { cle, libelle, finesse } ou null si
 * le test est incomplet. Sans toucher, renvoie la famille (cle « famille-… »).
 */
export function classeTexture({ boule, ruban, rubanCm, toucher } = {}) {
  if (boule === false) return classe('sable')
  if (boule !== true) return null
  if (ruban === false) return classe('sable-limoneux')
  if (ruban !== true || !positif(rubanCm)) return null
  const l = nombre(rubanCm)
  const famille = l <= TEXTURE.rubanLimonMaxCm ? 'limon'
    : l <= TEXTURE.rubanLimonArgileuxMaxCm ? 'limon-argileux' : 'argile'
  const variante = VARIANTES[famille][toucher]
  return variante ? classe(variante) : { cle: `famille-${famille}`, ...FAMILLES[famille] }
}

/** Pourcentages du test du bocal, arrondis, ou null si une couche manque. */
export function pourcentagesBocal({ sableCm, limonCm, argileCm } = {}) {
  const couches = [sableCm, limonCm, argileCm].map(nombre)
  if (couches.some(c => !Number.isFinite(c) || c < 0)) return null
  const total = couches.reduce((s, c) => s + c, 0)
  if (!(total > 0)) return null
  const [sable, limon, argile] = couches.map(c => Math.round(c / total * 100))
  return { sable, limon, argile }
}

/** Bande de pH de la RHS, ou null hors des bandes publiées (3 à 8). */
export function lecturePh(ph) {
  const v = nombre(ph)
  if (!Number.isFinite(v) || v < PH.bandes[0].min || v > PH.bandes.at(-1).max) return null
  return PH.bandes.find(b => v <= b.max)
}

/** Vitesse de drainage en cm/h, ou null. */
export function vitesseDrainage({ baisseCm, dureeH } = {}) {
  if (!positif(baisseCm) || !positif(dureeH)) return null
  return Math.round(nombre(baisseCm) / nombre(dureeH) * 10) / 10
}

/** Lecture du drainage { cle, texte, vitesse } ou null. */
export function lectureDrainage(d = {}) {
  const lecture = (cle, vitesse = null) => ({ cle, texte: DRAINAGE.lectures[cle], vitesse })
  if (d.eauApres24h === true) return lecture('lent')
  const v = vitesseDrainage(d)
  if (v === null) return null
  if (v < DRAINAGE.bonMinCmH) return lecture('plus-lent', v)
  if (v > DRAINAGE.bonMaxCmH) return lecture('plus-rapide', v)
  return lecture('bon', v)
}

/**
 * Conseils sourcés d'un diagnostic, dans l'ordre d'importance pour le choix de planche :
 * [{ cle, texte, typePlanche, source }]. Un diagnostic vide n'en donne aucun.
 */
export function conseilsSol(d = {}) {
  const cles = []
  if (d.coucheImpermeable === true) cles.push('bac-impermeable')
  if (d.nappeHaute === true) cles.push('bac-nappe')
  if (lectureDrainage(d)?.cle === 'lent') cles.push('drainage-lent')
  const finesse = classeTexture(d)?.finesse
  if (finesse === 'fine') cles.push('fine-mo')
  if (finesse === 'grossiere') cles.push('grossiere-mo', 'grossiere-arrosage')
  if (d.vinaigre === true) cles.push('calcaire')
  if (lecturePh(d.ph)?.cle === 'tres-acide') cles.push('tres-acide')
  return cles.map(cle => ({ cle, ...SOL.conseils[cle] }))
}

// ─── saisie ──────────────────────────────────────────────────────────────────
const OUI_NON = { oui: true, non: false }
const ouiNon = v => OUI_NON[v] ?? null
const texte = v => (typeof v === 'string' && v.trim() ? v.trim() : null)
export const CHAMPS_OUI_NON = ['boule', 'ruban', 'vinaigre', 'eauApres24h', 'nappeHaute', 'coucheImpermeable']
const CHAMPS_CHOIX = ['toucher', 'phMethode', 'drainageMethode']

/**
 * Lit le formulaire (textes ; 'oui' / 'non' / '' pour les questions) :
 * { ok: true, valeur } prêt pour la table `sol`, ou { ok: false, message }.
 */
export function lireDiagnostic(saisie) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(saisie.date ?? '')) return { ok: false, message: 'Saisir la date du diagnostic.' }
  const couche = libelle => ({ ...BORNES.coucheBocalCm, libelle })
  const r = lireChamps({
    rubanCm: { texte: saisie.rubanCm, borne: BORNES.rubanSolCm, optionnel: true },
    bocalSableCm: { texte: saisie.bocalSableCm, borne: couche('Couche de sable'), optionnel: true },
    bocalLimonCm: { texte: saisie.bocalLimonCm, borne: couche('Couche de limon'), optionnel: true },
    bocalArgileCm: { texte: saisie.bocalArgileCm, borne: couche("Couche d'argile"), optionnel: true },
    ph: { texte: saisie.ph, borne: BORNES.phSol, optionnel: true },
    baisseCm: { texte: saisie.baisseCm, borne: BORNES.baisseDrainageCm, optionnel: true },
    dureeH: { texte: saisie.dureeH, borne: BORNES.dureeDrainageH, optionnel: true },
  })
  if (!r.ok) return r
  const valeur = {
    date: saisie.date,
    zone: saisie.zone === '' || saisie.zone === null || saisie.zone === undefined ? null : Number(saisie.zone),
    ...r.valeurs,
    ...Object.fromEntries(CHAMPS_OUI_NON.map(c => [c, ouiNon(saisie[c])])),
    ...Object.fromEntries(CHAMPS_CHOIX.map(c => [c, texte(saisie[c])])),
    notes: texte(saisie.notes),
  }
  const releves = Object.entries(valeur).filter(([c, v]) => !['date', 'zone', 'notes'].includes(c) && v !== null)
  if (!releves.length) return { ok: false, message: 'Noter au moins un résultat de test.' }
  return { ok: true, valeur }
}

/** Valeurs du formulaire pour un diagnostic enregistré (inverse de lireDiagnostic). */
export function saisieDe(diag = {}) {
  const t = v => (v === null || v === undefined ? '' : String(v).replace('.', ','))
  const s = { date: diag.date ?? '', zone: diag.zone === null || diag.zone === undefined ? '' : String(diag.zone), notes: diag.notes ?? '' }
  for (const c of ['rubanCm', 'bocalSableCm', 'bocalLimonCm', 'bocalArgileCm', 'ph', 'baisseCm', 'dureeH']) s[c] = t(diag[c])
  for (const c of CHAMPS_OUI_NON) s[c] = diag[c] === true ? 'oui' : diag[c] === false ? 'non' : ''
  for (const c of CHAMPS_CHOIX) s[c] = diag[c] ?? ''
  return s
}

// ─── table `sol` (schéma 13) ─────────────────────────────────────────────────
// Une ligne par diagnostic daté : `date` (AAAA-MM-JJ), `zone` (0 à 5, null = terrain
// entier), puis les relevés bruts (boule, ruban, rubanCm, toucher, bocalSableCm,
// bocalLimonCm, bocalArgileCm, ph, phMethode, vinaigre, drainageMethode, baisseCm, dureeH,
// eauApres24h, nappeHaute, coucheImpermeable, notes). Les lectures sont recalculées à
// l'affichage, jamais stockées.

const parDateDecroissante = (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id - a.id

/** Ajoute un diagnostic, ou le remplace s'il porte un `id`. Renvoie son identifiant. */
export async function enregistrerDiagnostic(diag) {
  return db.sol.put({ ...diag })
}

export async function supprimerDiagnostic(id) {
  await db.sol.delete(id)
}

/** Tous les diagnostics, du plus récent au plus ancien. */
export async function lireDiagnostics() {
  return (await db.sol.toArray()).sort(parDateDecroissante)
}

/** Le diagnostic le plus récent d'une zone, sinon celui du terrain entier, sinon null. */
export async function diagnosticPourZone(zone) {
  const tous = await lireDiagnostics()
  const zoneVoulue = zone ?? null
  return (zoneVoulue !== null && tous.find(d => d.zone === zoneVoulue))
    || tous.find(d => (d.zone ?? null) === null)
    || null
}
