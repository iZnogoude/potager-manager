// Rotation : historique des familles et alerte de retour trop tôt (F1.6, #16).
import { describe, it, expect } from 'vitest'
import { historiqueRotation, alerteRotation } from './rotation.js'

const v = valeur => ({ valeur })
const plantes = [
  { id: 1, famille: v('Solanacées'), groupeRotation: v('solanacees') },   // tomate
  { id: 2, famille: v('Solanacées'), groupeRotation: v('solanacees') },   // pomme de terre
  { id: 3, famille: v('Apiacées'), groupeRotation: v('racines') },        // carotte
  { id: 4, famille: v('Amaranthacées'), groupeRotation: v('racines') },   // betterave
  { id: 5, famille: v('Amaranthacées') },                                 // blette, sans groupe
  { id: 6, famille: v('Solanacées'), groupeRotation: v('hors-rotation') },// aubergine
  { id: 7 },                                                              // plante sans famille
]
const culture = (planteId, saison, plancheId = 1) => ({ plancheId, planteId, saison })
const note = (type, planteId, date, plancheId = 1) => ({ type, planteId, date, plancheId })

describe('historiqueRotation', () => {
  it('réunit cultures et journal, par saison, sans doublon', () => {
    const cultures = [culture(1, 2026), culture(3, 2027), culture(1, 2027, 2)]
    const journal = [note('plantation', 1, '2026-05-01'), note('semis', 4, '2025-04-01'), note('arrosage', 5, '2024-06-01')]
    expect(historiqueRotation({ plancheId: 1, cultures, journal })).toEqual([
      { saison: 2027, planteIds: [3] }, { saison: 2026, planteIds: [1] }, { saison: 2025, planteIds: [4] },
    ])
  })

  it('ne compte pas la récolte d\'hiver d\'une culture de l\'année précédente', () => {
    const h = historiqueRotation({ plancheId: 1, cultures: [culture(3, 2026)], journal: [note('recolte', 3, '2027-02-01')] })
    expect(h.map(x => x.saison)).toEqual([2026])
  })

  it('compte une récolte dont rien d\'autre ne garde la trace', () => {
    expect(historiqueRotation({ plancheId: 1, cultures: [], journal: [note('recolte', 3, '2027-07-01')] }))
      .toEqual([{ saison: 2027, planteIds: [3] }])
  })
})

describe('alerteRotation', () => {
  const alerte = (planteId, saison, o = {}) =>
    alerteRotation({ plancheId: 1, planteId, saison, cycle: 3, plantes, cultures: [culture(1, 2025)], journal: [], ...o })

  it('avertit quand la famille revient avant la fin du cycle', () => {
    expect(alerte(2, 2027)).toEqual({ famille: 'Solanacées', groupe: 'solanacees', derniereSaison: 2025, saisonConseillee: 2028, planteIds: [1] })
    expect(alerte(2, 2028)).toBeNull()
    expect(alerte(2, 2028, { cycle: 4 }).saisonConseillee).toBe(2029)
  })

  it('suit aussi le groupe de la RHS, au-delà de la famille', () => {
    expect(alerte(4, 2027, { cultures: [culture(3, 2026)] })).toMatchObject({ famille: null, groupe: 'racines', derniereSaison: 2026 })
  })

  it('sans groupe, compare la famille', () => {
    expect(alerte(5, 2027, { cultures: [culture(4, 2026)] })).toMatchObject({ famille: 'Amaranthacées' })
  })

  it('laisse tranquilles les plantes hors rotation, dans les deux sens', () => {
    expect(alerte(6, 2026)).toBeNull()
    expect(alerte(1, 2026, { cultures: [culture(6, 2025)] })).toBeNull()
  })

  it('ne dit rien dans la même saison, sans famille ou sur une autre planche', () => {
    expect(alerte(2, 2025)).toBeNull()
    expect(alerte(7, 2026, { cultures: [culture(7, 2025)] })).toBeNull()
    expect(alerte(2, 2026, { cultures: [culture(1, 2025, 2)] })).toBeNull()
  })

  it('voit aussi ce que seul le journal montre', () => {
    expect(alerte(2, 2027, { cultures: [], journal: [note('plantation', 1, '2026-05-01')] })).toMatchObject({ derniereSaison: 2026 })
  })
})
