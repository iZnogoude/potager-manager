import { describe, it, expect } from 'vitest'
import { chargerMateriel, TYPES_MATERIEL, formaterPlage } from './materiel.js'
import SOURCES from '../data/sources.json'

// Types demandés par le CDC F1.11
const ATTENDUS = [
  'goutte-a-goutte', 'goutteur-autoregulant', 'tuyau-poreux', 'micro-aspersion', 'oya',
  'programmateur-electrovanne', 'programmateur-bille', 'filtre', 'regulateur', 'raccord-cuve',
]

describe('catalogue de types de matériel', () => {
  it('livre les dix types du CDC, aucun refusé', () => {
    expect(chargerMateriel().refuses).toEqual([])
    expect(TYPES_MATERIEL.map(t => t.cle)).toEqual(ATTENDUS)
  })

  it('chaque plage porte une source connue ; un type sans plage le dit', () => {
    const ids = new Set(SOURCES.sources.map(s => s.id))
    for (const t of TYPES_MATERIEL) {
      if (!t.plages.length) expect(t.sansPlage, t.cle).toBeTruthy()
      for (const p of t.plages) expect(ids.has(p.source), `${t.cle} ${p.modele}`).toBe(true)
    }
  })

  it('refuse un type dont une plage n\'a pas de source connue', () => {
    const r = chargerMateriel({ types: [{ cle: 'x', nom: 'X', plages: [{ modele: 'M', minBar: 1, source: 'inconnue' }] }] })
    expect(r.types).toEqual([])
    expect(r.refuses[0].raisons.join()).toContain('source inconnue')
  })

  it('écrit une plage en bar, à la française', () => {
    expect(formaterPlage({ minBar: 0.14, maxBar: 1.03 })).toBe('0,14 à 1,03 bar')
    expect(formaterPlage({ minBar: 0, maxBar: 6 })).toBe('0 à 6 bar')
    expect(formaterPlage({ minBar: 1 })).toBe('à partir de 1 bar')
  })
})
