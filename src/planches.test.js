import { describe, it, expect } from 'vitest'
import { TYPES_PLANCHE, conseilPlanche } from './planches.js'

// 1,2 m × 2,5 m = 3 m² : à 1 cm d'épaisseur, 30 L
const planche = (autres) => ({ largeurCm: 120, longueurCm: 250, ...autres })
const quantite = (conseil, cle) => conseil.quantites.find(q => q.cle === cle)

describe('types de planches', () => {
  it('propose les quatre types du CDC', () => {
    expect(TYPES_PLANCHE.map(t => t.cle)).toEqual(['pleine-terre', 'bac', 'lasagne', 'butte'])
  })

  it('présente butte et lasagne comme une tradition non démontrée', () => {
    for (const type of ['butte', 'lasagne']) {
      const c = conseilPlanche(planche({ type }))
      expect(c.niveau).toBe('tradition')
      expect(c.reperes.join(' ')).toMatch(/non démontré/i)
    }
  })
})

describe('quantités à prévoir', () => {
  it('pleine terre : 10 à 15 cm de compost la première année, 5 cm ensuite', () => {
    const c = conseilPlanche(planche({ type: 'pleine-terre' }))
    expect(quantite(c, 'compost-creation')).toMatchObject({ minL: 300, maxL: 450 })
    expect(quantite(c, 'compost-annuel')).toMatchObject({ minL: 150, maxL: 150 })
  })

  it('paillis de 5 à 7,5 cm, quel que soit le type, même sans type choisi', () => {
    for (const type of [undefined, 'pleine-terre', 'bac', 'lasagne', 'butte']) {
      expect(quantite(conseilPlanche(planche({ type })), 'paillis')).toMatchObject({ minL: 150, maxL: 225 })
    }
  })

  it('bac : mélange 3 / 2 / 7, rempli à 5 cm du bord', () => {
    // 35 cm de profondeur → 30 cm remplis → 900 L, soit 12 parts de 75 L
    const c = conseilPlanche(planche({ type: 'bac', profondeurCm: 35 }))
    expect(quantite(c, 'melange').minL).toBe(900)
    expect(quantite(c, 'melange').parts.map(p => p.litres)).toEqual([225, 150, 525])
  })

  it('bac sans profondeur : pas de volume inventé, la profondeur est demandée', () => {
    const c = conseilPlanche(planche({ type: 'bac' }))
    expect(quantite(c, 'melange')).toBeUndefined()
    expect(c.manque).toMatch(/profondeur/i)
  })

  it('lasagne et butte : aucune quantité de construction sans source', () => {
    for (const type of ['lasagne', 'butte']) {
      expect(conseilPlanche(planche({ type })).quantites.map(q => q.cle)).toEqual(['paillis'])
    }
  })

  it('sans dimensions : aucune quantité', () => {
    expect(conseilPlanche({ type: 'pleine-terre' }).quantites).toEqual([])
  })
})

describe('alerte de largeur', () => {
  const alerte = (largeurCm, longueurCm = 300, type) => conseilPlanche({ largeurCm, longueurCm, type }).alerteLargeur

  it('rien à 1,2 m', () => expect(alerte(120)).toBeNull())
  it('avertit au-delà de 1,2 m', () => expect(alerte(121)).toMatch(/1,2 m/))
  it('regarde le petit côté, quelle que soit l’orientation', () => {
    expect(alerte(300, 120)).toBeNull()
    expect(alerte(300, 150)).toMatch(/marcher/)
  })
  it('un bac surélevé se limite à 1,5 m', () => {
    expect(alerte(140, 300, 'bac')).toBeNull()
    expect(alerte(160, 300, 'bac')).toMatch(/1,5 m/)
  })
})
