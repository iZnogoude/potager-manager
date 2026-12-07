// Tâches à venir (F1.10, #15), testées par l'entrée publique du module calendrier.
import { describe, it, expect } from 'vitest'
import { tachesAVenir } from './calendrier.js'

const gel = { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' }
// Gel au 15/04/2027 : semis sous abri 25/02 → 18/03, repiquage 22/04 → 29/04, récolte 26/06 → 03/07
const tomate = {
  id: 1,
  semisAbri: { semaines: { min: 6, max: 8 } },
  miseEnPlace: { options: [{ mode: 'repiquage', semaines: { min: 1, max: 2 } }] },
  recolteJours: { min: 65, max: 65, depuis: 'repiquage' },
}
const planches = [{ id: 7 }]
const culture = { id: 3, plancheId: 7, planteId: 1, saison: 2027 }
const taches = (o = {}) => tachesAVenir({ cultures: [culture], plantes: [tomate], planches, journal: [], gel, jour: '2027-03-01', semaines: 4, ...o })
const sansCompost = o => taches(o).filter(t => t.type !== 'compost')
const note = (type, date, o = {}) => ({ type, date, plancheId: 7, planteId: 1, ...o })

describe('tachesAVenir', () => {
  it('liste ce qui tombe dans les prochaines semaines', () => {
    expect(sansCompost()).toMatchObject([{ type: 'semisAbri', plancheId: 7, planteId: 1, debut: '2027-02-25', fin: '2027-03-18' }])
    expect(sansCompost({ semaines: 8 }).map(t => t.type)).toEqual(['semisAbri', 'repiquage'])
    expect(sansCompost({ jour: '2027-06-20' }).map(t => t.type)).toEqual(['recolte'])
  })

  it('oublie une période terminée', () => {
    expect(sansCompost({ jour: '2027-03-19' })).toEqual([])
  })

  it('retire ce que le journal montre fait', () => {
    expect(sansCompost({ journal: [note('semis', '2027-02-20')] })).toEqual([])
    expect(sansCompost({ jour: '2027-04-20', journal: [note('plantation', '2027-04-23')] })).toEqual([])
    expect(sansCompost({ jour: '2027-06-28', journal: [note('recolte', '2027-06-27')] })).toEqual([])
  })

  it('un repiquage noté vaut aussi pour le semis', () => {
    expect(sansCompost({ semaines: 8, journal: [note('plantation', '2027-03-01')] })).toEqual([])
  })

  it('ignore une note d\'une autre planche, d\'une autre plante ou d\'une autre année', () => {
    const journal = [note('semis', '2027-02-20', { plancheId: 8 }), note('semis', '2027-02-20', { planteId: 2 }), note('semis', '2026-02-20')]
    expect(sansCompost({ journal })).toHaveLength(1)
  })

  it('une note ne solde qu\'une culture : les semis successifs restent', () => {
    const cultures = [culture, { ...culture, id: 4 }]
    expect(sansCompost({ cultures, journal: [note('semis', '2027-02-20')] })).toHaveLength(1)
  })

  it('propose le compost de fin d\'hiver sur chaque planche, jusqu\'à ce qu\'il soit noté', () => {
    const compost = o => taches({ cultures: [], gel: null, jour: '2027-01-20', ...o }).filter(t => t.type === 'compost')
    expect(compost()).toMatchObject([{ plancheId: 7, planteId: null, debut: '2027-02-01', fin: '2027-03-10' }])
    expect(compost({ journal: [note('compost', '2027-02-02', { planteId: null })] })).toEqual([])
    expect(compost({ jour: '2027-03-11' })).toEqual([])
  })
})
