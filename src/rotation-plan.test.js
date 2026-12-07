// Plan de rotation pluriannuel : génération, intercultures, écarts (F1.6, #17).
import { describe, it, expect } from 'vitest'
import { groupesDuPlan, groupePrevu, genererPlan, interculture, ecartsPlan } from './rotation.js'

const v = valeur => ({ valeur })
const plantes = [
  { id: 1, groupeRotation: v('solanacees') },     // pomme de terre
  { id: 2, groupeRotation: v('legumineuses') },   // haricot
  { id: 3, groupeRotation: v('choux') },          // chou
  { id: 4, groupeRotation: v('racines') },        // carotte
  { id: 5, groupeRotation: v('hors-rotation') },  // courgette
  { id: 6 },                                      // blette, groupe inconnu
  { id: 7, groupeRotation: v('alliacees') },      // oignon
]
const plan = (groupeDepart, o = {}) => ({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart, ...o })

describe('groupes du plan (RHS)', () => {
  it('3 ans : pommes de terre → légumineuses, alliacées et racines → choux', () => {
    expect(groupesDuPlan(3).map(g => g.cle)).toEqual(['pommes-de-terre', 'legumineuses-alliacees-racines', 'choux'])
    expect(groupesDuPlan(3)[1].groupes).toEqual(['legumineuses', 'alliacees', 'racines'])
  })

  it('4 ans : légumineuses → choux → pommes de terre → alliacées et racines', () => {
    expect(groupesDuPlan(4).map(g => g.cle)).toEqual(['legumineuses', 'choux', 'pommes-de-terre', 'alliacees-racines'])
  })

  it('refuse un autre cycle', () => {
    expect(() => groupesDuPlan(5)).toThrow()
  })
})

describe('groupePrevu', () => {
  it('chaque planche avance d\'un groupe par an, puis recommence', () => {
    const p = plan('pommes-de-terre')
    expect([2027, 2028, 2029, 2030].map(a => groupePrevu(p, a).cle))
      .toEqual(['pommes-de-terre', 'legumineuses-alliacees-racines', 'choux', 'pommes-de-terre'])
    expect(groupePrevu(plan('choux'), 2028).cle).toBe('pommes-de-terre')
    expect(groupePrevu(plan('alliacees-racines', { cycle: 4 }), 2028).cle).toBe('legumineuses')
  })

  it('rien avant l\'année 1, ni sans groupe valable pour le cycle', () => {
    expect(groupePrevu(plan('choux'), 2026)).toBeNull()
    expect(groupePrevu(plan(null), 2027)).toBeNull()
    expect(groupePrevu(plan('legumineuses'), 2027)).toBeNull() // clé du plan sur 4 ans
  })
})

describe('genererPlan', () => {
  it('donne le cycle complet de chaque planche depuis l\'année 1', () => {
    const r = genererPlan([plan('choux'), plan('pommes-de-terre', { plancheId: 2 })])
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ plancheId: 1 })
    expect(r[0].annees.map(a => [a.annee, a.groupe.cle])).toEqual([
      [2027, 'choux'], [2028, 'pommes-de-terre'], [2029, 'legumineuses-alliacees-racines'],
    ])
    expect(r[1].annees).toHaveLength(3)
  })

  it('une planche sans groupe de départ reste dans le plan, sans années', () => {
    expect(genererPlan([plan(null)])[0].annees).toEqual([])
  })
})

describe('interculture', () => {
  const especes = [
    { cle: 'moutarde', groupeRotation: v('choux') },
    { cle: 'vesce', groupeRotation: v('legumineuses') },
    { cle: 'phacelie' },
  ]

  it('entre deux années : groupe d\'avant, groupe d\'après', () => {
    const r = interculture(plan('pommes-de-terre'), 2027, especes)
    expect(r.avant.cle).toBe('pommes-de-terre')
    expect(r.apres.cle).toBe('legumineuses-alliacees-racines')
  })

  it('écarte un engrais vert de la famille des légumineuses avant les légumineuses', () => {
    const r = interculture(plan('pommes-de-terre'), 2027, especes)
    expect(r.compatibles.map(e => e.cle)).toEqual(['moutarde', 'phacelie'])
    expect(r.exclues).toEqual([{ espece: especes[1], groupe: 'legumineuses', cote: 'apres' }])
  })

  it('écarte la moutarde avant et après les choux', () => {
    const avant = interculture(plan('legumineuses-alliacees-racines'), 2027, especes) // → choux
    expect(avant.exclues.map(x => [x.espece.cle, x.cote])).toEqual([['moutarde', 'apres'], ['vesce', 'avant']])
    const apres = interculture(plan('choux'), 2027, especes) // choux → pommes de terre
    expect(apres.exclues.map(x => [x.espece.cle, x.cote])).toEqual([['moutarde', 'avant']])
  })

  it('null hors du plan', () => {
    expect(interculture(plan('choux'), 2026, especes)).toBeNull()
    expect(interculture(plan(null), 2027, especes)).toBeNull()
  })
})

describe('ecartsPlan', () => {
  const culture = (planteId, saison, plancheId = 1) => ({ plancheId, planteId, saison })
  const ecarts = (o = {}) => ecartsPlan({ plan: plan('pommes-de-terre'), plantes, cultures: [], journal: [], jusqua: 2029, ...o })

  it('signale une plante d\'un autre groupe que celui prévu', () => {
    const r = ecarts({ cultures: [culture(1, 2027), culture(3, 2028), culture(4, 2028)] })
    expect(r.map(a => a.annee)).toEqual([2027, 2028, 2029])
    expect(r[0]).toMatchObject({ prevu: { cle: 'pommes-de-terre' }, horsPlan: [], ecart: false, rien: false })
    expect(r[1]).toMatchObject({ horsPlan: [3], ecart: true }) // chou au lieu de légumineuses, alliacées, racines
    expect(r[2]).toMatchObject({ rien: true, ecart: false })
  })

  it('lit aussi le journal', () => {
    const r = ecarts({ journal: [{ plancheId: 1, planteId: 2, type: 'semis', date: '2027-04-01' }], jusqua: 2027 })
    expect(r[0]).toMatchObject({ horsPlan: [2], ecart: true })
  })

  it('ignore les plantes hors rotation et met à part celles sans groupe', () => {
    const r = ecarts({ cultures: [culture(5, 2027), culture(6, 2027)], jusqua: 2027 })
    expect(r[0]).toMatchObject({ horsPlan: [], sansGroupe: [6], ecart: false, rien: false })
  })

  it('ne regarde que la planche du plan, et pas avant l\'année 1', () => {
    const r = ecarts({ cultures: [culture(3, 2027, 2), culture(3, 2026)], jusqua: 2027 })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ horsPlan: [], rien: true })
  })

  it('aucun écart calculable sans groupe de départ', () => {
    expect(ecarts({ plan: plan(null) })).toEqual([])
  })
})
