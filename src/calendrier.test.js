// Calendrier calculé (F1.3, #13), testé par l'entrée publique du module.
import { describe, it, expect } from 'vitest'
import { calendrierCulture, ajouterJours } from './calendrier.js'

const gel = { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' }
const tomate = {
  semisAbri: { semaines: { min: 6, max: 8 } },
  miseEnPlace: { options: [{ mode: 'repiquage', semaines: { min: 1, max: 2 } }] },
  recolteJours: { min: 65, max: 65, depuis: 'repiquage' },
}
const calcul = (o = {}) => calendrierCulture({ plante: tomate, gel, annee: 2027, ...o })
const etape = (r, cle) => r.etapes.find(e => e.cle === cle)

describe('calendrierCulture', () => {
  it('calcule semis sous abri, repiquage et récolte depuis la date de gel', () => {
    const r = calcul()
    expect(etape(r, 'semisAbri')).toMatchObject({ debut: '2027-02-25', fin: '2027-03-18' })
    expect(etape(r, 'miseEnPlace')).toMatchObject({ type: 'repiquage', debut: '2027-04-22', fin: '2027-04-29' })
    expect(etape(r, 'recolte')).toMatchObject({ debut: '2027-06-26', fin: '2027-07-03' })
    expect(r.manques).toEqual([])
  })

  it('suit la date de gel retenue selon le risque', () => {
    const prudent = { derniere: { mediane: '04-15', quintile: '04-29' }, premiere: null, risque: 'quintile' }
    expect(etape(calcul({ gel: prudent }), 'miseEnPlace').debut).toBe('2027-05-06')
  })

  it('ne calcule rien sans date de gel', () => {
    expect(calcul({ gel: null }).etapes).toEqual([])
  })

  it('applique un décalage manuel, répercuté sur ce qui en découle', () => {
    const r = calcul({ culture: { decalages: { miseEnPlace: 10 } } })
    expect(etape(r, 'miseEnPlace')).toMatchObject({ debut: '2027-05-02', fin: '2027-05-09', decalage: 10 })
    expect(etape(r, 'recolte').debut).toBe('2027-07-06')
    expect(etape(r, 'semisAbri').debut).toBe('2027-02-25')
  })

  it('une date saisie sur la culture remplace la date calculée', () => {
    const r = calcul({ culture: { datePlantation: '2027-05-20', decalages: { miseEnPlace: 10 } } })
    expect(etape(r, 'miseEnPlace')).toMatchObject({ debut: '2027-05-20', fin: '2027-05-20', saisie: true })
    expect(etape(r, 'recolte').debut).toBe('2027-07-24')
  })

  it('signale ce qui ne se calcule pas depuis le gel, et l\'accepte saisi', () => {
    const carotte = {
      miseEnPlace: { options: [{ mode: 'semis', solMinC: 16 }] },
      recolteJours: { min: 70, max: 70, depuis: 'semis' },
    }
    const r = calendrierCulture({ plante: carotte, gel, annee: 2027 })
    expect(r.etapes).toEqual([])
    expect(r.manques.join(' ')).toMatch(/16 °C/)
    const saisi = calendrierCulture({ plante: carotte, gel, annee: 2027, culture: { dateSemis: '2027-05-01' } })
    expect(etape(saisi, 'miseEnPlace')).toMatchObject({ type: 'semis', debut: '2027-05-01' })
    expect(etape(saisi, 'recolte').debut).toBe('2027-07-10')
  })

  it('compte la récolte depuis le semis sous abri quand la source le dit', () => {
    const oignon = { ...tomate, recolteJours: { min: 110, max: 110, depuis: 'semis' } }
    expect(etape(calendrierCulture({ plante: oignon, gel, annee: 2027 }), 'recolte').debut).toBe('2027-06-15')
  })

  it('« au moins N semaines » donne une date de début, marquée ouverte', () => {
    const p = { miseEnPlace: { options: [{ mode: 'semis', semaines: { min: 2, max: null } }] } }
    const r = calendrierCulture({ plante: p, gel, annee: 2027 })
    expect(etape(r, 'miseEnPlace')).toMatchObject({ debut: '2027-04-29', fin: '2027-04-29', ouvert: true })
    expect(r.manques.join(' ')).toMatch(/récolte non renseignée/)
  })

  it('laisse choisir la façon de mettre en place', () => {
    const blette = { ...tomate, miseEnPlace: { options: [tomate.miseEnPlace.options[0], { mode: 'semis', semaines: { min: -4, max: -4 } }] } }
    const r = calendrierCulture({ plante: blette, gel, annee: 2027, culture: { mode: 'semis' } })
    expect(r.modes).toEqual(['repiquage', 'semis'])
    expect(etape(r, 'miseEnPlace')).toMatchObject({ type: 'semis', debut: '2027-03-18' })
    expect(etape(r, 'semisAbri')).toBeUndefined()
  })

  it('le dit quand le catalogue n\'a aucune date', () => {
    expect(calendrierCulture({ plante: {}, gel, annee: 2027 }).manques).toHaveLength(1)
  })
})

it('ajouterJours passe les mois et les années', () => {
  expect(ajouterJours('2027-12-30', 3)).toBe('2028-01-02')
})
