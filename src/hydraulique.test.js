import { describe, it, expect } from 'vitest'
import { calculerPressionPlanche, controlerMateriel, BAR_PAR_METRE } from './hydraulique.js'

const niveaux = [
  { id: 1, nom: 'Niveau 1 (bas)', altitudeCm: 0 },
  { id: 2, nom: 'Niveau 2', altitudeCm: 150 },
  { id: 3, nom: 'Niveau 3', altitudeCm: 300 },
]

const cuve = (extra = {}) => ({ id: 10, niveauId: 1, hauteurSupportCm: 0, hauteurCuveCm: 100, ...extra })
const planche = (extra = {}) => ({ id: 20, niveauId: 1, ...extra })

describe('calculerPressionPlanche', () => {
  it('utilise 0,0981 bar par mètre de dénivelé', () => {
    expect(BAR_PAR_METRE).toBe(0.0981)
  })

  it('cuve posée sur le niveau bas, planche sur le même niveau : 0 bar cuve vide, hauteur d\'eau cuve pleine', () => {
    const r = calculerPressionPlanche({ cuve: cuve(), planche: planche(), niveaux })
    expect(r.statut).toBe('ok')
    expect(r.videBar).toBeCloseTo(0, 6)
    expect(r.pleineBar).toBeCloseTo(0.0981, 6)
    expect(r.ecoulementPossible).toBe(true) // pleine > 0
  })

  it('support et niveau de la cuve s\'ajoutent, planche plus basse : dénivelé depuis le fond de la cuve', () => {
    const r = calculerPressionPlanche({
      cuve: cuve({ niveauId: 3, hauteurSupportCm: 50, hauteurCuveCm: 116 }),
      planche: planche({ niveauId: 1 }),
      niveaux,
    })
    expect(r.videBar).toBeCloseTo(3.5 * 0.0981, 6)
    expect(r.pleineBar).toBeCloseTo(4.66 * 0.0981, 6)
  })

  it('planche plus haute que la cuve : pression négative et aucun écoulement possible', () => {
    const r = calculerPressionPlanche({
      cuve: cuve({ niveauId: 1, hauteurCuveCm: 100 }),
      planche: planche({ niveauId: 2 }),
      niveaux,
    })
    expect(r.videBar).toBeCloseTo(-1.5 * 0.0981, 6)
    expect(r.pleineBar).toBeCloseTo(-0.5 * 0.0981, 6)
    expect(r.ecoulementPossible).toBe(false)
  })

  it('planche entre le fond et le haut de la cuve : écoulement seulement quand la cuve est assez pleine', () => {
    const r = calculerPressionPlanche({
      cuve: cuve({ niveauId: 2, hauteurCuveCm: 100 }),
      planche: planche({ niveauId: 2 }),
      niveaux,
    })
    expect(r.videBar).toBeCloseTo(0, 6)
    expect(r.pleineBar).toBeGreaterThan(0)
    expect(r.ecoulementPossible).toBe(true)
  })

  it('hauteur de cuve inconnue : pression cuve pleine non calculée (pas de valeur inventée)', () => {
    const r = calculerPressionPlanche({
      cuve: cuve({ hauteurCuveCm: undefined, niveauId: 2 }),
      planche: planche({ niveauId: 1 }),
      niveaux,
    })
    expect(r.statut).toBe('ok')
    expect(r.videBar).toBeCloseTo(1.5 * 0.0981, 6)
    expect(r.pleineBar).toBeNull()
  })

  it('niveau de la cuve non renseigné : rien n\'est calculé', () => {
    const r = calculerPressionPlanche({ cuve: cuve({ niveauId: null }), planche: planche(), niveaux })
    expect(r.statut).toBe('niveau-cuve-inconnu')
    expect(r.videBar).toBeNull()
    expect(r.pleineBar).toBeNull()
  })

  it('niveau de la planche non renseigné : rien n\'est calculé', () => {
    const r = calculerPressionPlanche({ cuve: cuve(), planche: planche({ niveauId: undefined }), niveaux })
    expect(r.statut).toBe('niveau-planche-inconnu')
    expect(r.videBar).toBeNull()
  })

  it('niveau référencé mais supprimé : traité comme non renseigné', () => {
    const r = calculerPressionPlanche({ cuve: cuve({ niveauId: 99 }), planche: planche(), niveaux })
    expect(r.statut).toBe('niveau-cuve-inconnu')
  })
})

// Contrôle d'un matériel raccordé à une planche (CDC F1.11, #20). Les valeurs attendues
// sont calculées à la main : 1 m d'eau = 0,0981 bar.
describe('controlerMateriel', () => {
  // cuve de 1 m posée sur 1 m de support, planche au même niveau :
  // 0,0981 bar cuve presque vide, 0,1962 bar cuve pleine
  const pression = calculerPressionPlanche({ cuve: cuve({ hauteurSupportCm: 100 }), planche: planche(), niveaux })

  it('minimum atteint cuve vide et pleine : aucun avertissement', () => {
    const r = controlerMateriel(pression, { pressionMinBar: 0.05 })
    expect(r).toMatchObject({ vide: 'ok', pleine: 'ok', alerte: false, explication: null })
  })

  it('minimum atteint seulement cuve pleine : avertissement expliqué', () => {
    const r = controlerMateriel(pression, { pressionMinBar: 0.14 })
    expect(r).toMatchObject({ vide: 'sous-minimum', pleine: 'ok', alerte: true })
    expect(r.explication).toContain('cuve se vide')
    expect(r.explication).toContain('0,098 bar')
    expect(r.explication).toContain('0,14 bar')
    // (0,14 - 0,0981) / 0,0981 = 0,43 m
    expect(r.explication).toContain('0,5 m')
  })

  it('minimum jamais atteint : avertissement expliqué, avec le dénivelé manquant cuve pleine', () => {
    const r = controlerMateriel(pression, { pressionMinBar: 0.5 })
    expect(r).toMatchObject({ vide: 'sous-minimum', pleine: 'sous-minimum', alerte: true })
    expect(r.explication).toContain('même cuve pleine')
    expect(r.explication).toContain('0,196 bar')
    // (0,5 - 0,1962) / 0,0981 = 3,097 m, arrondi au dixième supérieur
    expect(r.explication).toContain('3,1 m')
  })

  it('maximum dépassé : avertissement', () => {
    const r = controlerMateriel(pression, { pressionMinBar: 0.01, pressionMaxBar: 0.15 })
    expect(r).toMatchObject({ vide: 'ok', pleine: 'au-dessus-maximum', alerte: true })
    expect(r.explication).toContain('0,15 bar')
  })

  it('minimum non saisi : pas de verdict inventé', () => {
    const r = controlerMateriel(pression, {})
    expect(r).toMatchObject({ vide: 'inconnu', pleine: 'inconnu', alerte: false })
    expect(r.explication).toContain('pression minimale')
  })

  it('hauteur de cuve inconnue : seul le cas cuve vide est jugé', () => {
    const p = calculerPressionPlanche({ cuve: cuve({ hauteurCuveCm: undefined, hauteurSupportCm: 100 }), planche: planche(), niveaux })
    const r = controlerMateriel(p, { pressionMinBar: 0.14 })
    expect(r).toMatchObject({ vide: 'sous-minimum', pleine: 'inconnu', alerte: true })
    expect(r.explication).toContain('hauteur de la cuve')
  })

  it('niveau non renseigné : rien n\'est jugé', () => {
    const p = calculerPressionPlanche({ cuve: cuve({ niveauId: null }), planche: planche(), niveaux })
    const r = controlerMateriel(p, { pressionMinBar: 0.14 })
    expect(r).toMatchObject({ vide: 'inconnu', pleine: 'inconnu', alerte: false })
    expect(r.explication).toContain('Niveau de la cuve')
  })
})
