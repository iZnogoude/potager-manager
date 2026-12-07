// Alerte d'association à l'installation d'une culture (F1.4, #12), testée par l'entrée
// publique du module associations.
import { describe, it, expect } from 'vitest'
import { alertesAssociation } from './associations.js'

const planche = (id, x) => ({ id, nom: `P${id}`, x, y: 0, largeurCm: 100, longueurCm: 200 })
const planches = [planche(1, 0), planche(2, 150), planche(3, 900)]
const assoc = (o = {}) => ({
  id: 1, relation: 'defavorable', niveau: 'tradition', affirmation: 'A et B se gênent.',
  plantes1Ids: [10], plantes2Ids: [20], planteIds: [10, 20], ...o,
})
const culture = (plancheId, planteId, saison = 2027, id = plancheId * 100 + planteId) => ({ id, plancheId, planteId, saison })

const alertes = (o = {}) => alertesAssociation({
  planteId: 10, plancheId: 1, saison: 2027, planches, distanceCm: 100,
  cultures: [culture(1, 20)], associations: [assoc()], ...o,
})

describe('alertesAssociation', () => {
  it('avertit pour une plante mal associée dans la même planche', () => {
    const [a] = alertes()
    expect(a).toMatchObject({ autrePlanteId: 20, voisine: false })
    expect(a.planche.id).toBe(1)
    expect(a.association.niveau).toBe('tradition')
  })

  it('vaut dans les deux sens', () => {
    expect(alertes({ planteId: 20, cultures: [culture(1, 10)] })).toHaveLength(1)
  })

  it('avertit pour une planche voisine, pas pour une planche éloignée', () => {
    expect(alertes({ cultures: [culture(2, 20)] })[0]).toMatchObject({ voisine: true })
    expect(alertes({ cultures: [culture(3, 20)] })).toEqual([])
    expect(alertes({ cultures: [culture(2, 20)], distanceCm: 10 })).toEqual([])
  })

  it('ignore une autre saison', () => {
    expect(alertes({ cultures: [culture(1, 20, 2026)] })).toEqual([])
  })

  it('ignore les associations favorables, les cultures préalables et les mythes', () => {
    for (const a of [assoc({ relation: 'favorable' }), assoc({ relation: 'culture-prealable' }), assoc({ niveau: 'mythe' })]) {
      expect(alertes({ associations: [a] })).toEqual([])
    }
  })

  it('tient compte d\'une ancienne association « mauvaise » du jardinier, non sourcée', () => {
    const ancienne = { id: 9, type: 'mauvaise', plantes1Ids: [10], plantes2Ids: [20], planteIds: [10, 20] }
    expect(alertes({ associations: [ancienne] })).toHaveLength(1)
  })

  it('une seule alerte par association, planche et plante, même si la culture est en double', () => {
    expect(alertes({ cultures: [culture(1, 20, 2027, 1), culture(1, 20, 2027, 2)] })).toHaveLength(1)
  })

  it('reconnaît la même fiche du catalogue enregistrée deux fois (#48)', () => {
    const plantes = [{ id: 10, cle: 'a' }, { id: 11, cle: 'a' }, { id: 20, cle: 'b' }, { id: 21, cle: 'b' }]
    expect(alertes({ plantes, planteId: 11, cultures: [culture(1, 21)] })).toHaveLength(1)
  })

  it('donne les preuves les plus solides d\'abord', () => {
    const r = alertes({ associations: [assoc(), assoc({ id: 2, niveau: 'prouve' })] })
    expect(r.map(a => a.association.niveau)).toEqual(['prouve', 'tradition'])
  })
})
