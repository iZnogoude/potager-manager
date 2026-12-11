// Journal d'une planche et bilan des récoltes (CDC F1.10, #14).
import { describe, it, expect } from 'vitest'
import { lireEntree, bilanRecoltes } from './journal.js'

const saisie = plus => ({ type: 'recolte', date: '2027-07-14', planteId: '3', quantite: '1,5', unite: 'kg', note: '', ...plus })
const lire = plus => lireEntree(saisie(plus), '2027-07-20')

describe('saisie d\'une entrée de journal', () => {
  it('lit une récolte avec sa quantité', () => {
    expect(lire()).toEqual({ ok: true, valeur: { type: 'recolte', date: '2027-07-14', planteId: 3, quantite: 1.5, unite: 'kg', note: '' } })
  })

  it('exige la plante pour semé, planté et récolté', () => {
    for (const type of ['semis', 'plantation', 'recolte']) expect(lire({ type, planteId: '' }).message).toMatch(/Plante/)
  })

  it('exige une quantité récoltée, entière quand elle se compte en pièces', () => {
    expect(lire({ quantite: '' }).ok).toBe(false)
    expect(lire({ quantite: '2.5', unite: 'piece' }).ok).toBe(false)
    expect(lire({ quantite: '4', unite: 'piece' }).valeur.quantite).toBe(4)
  })

  it('accepte un arrosage sans plante et ne garde pas de quantité', () => {
    expect(lire({ type: 'arrosage', planteId: '' }).valeur).toMatchObject({ planteId: null, quantite: null, unite: null })
  })

  it('demande un texte pour une observation', () => {
    expect(lire({ type: 'observation', note: '  ' }).ok).toBe(false)
    expect(lire({ type: 'observation', note: ' pucerons ' }).valeur.note).toBe('pucerons')
  })

  it('refuse une date absente ou à venir', () => {
    expect(lire({ date: '' }).ok).toBe(false)
    expect(lire({ date: '2027-07-21' }).message).toMatch(/à venir/)
  })
})

describe('compost', () => {
  it('se note sans plante', () => {
    expect(lire({ type: 'compost', planteId: '' }).ok).toBe(true)
  })
})

describe('bilan des récoltes', () => {
  const r = (date, planteId, quantite, unite = 'kg') => ({ type: 'recolte', date, planteId, quantite, unite })

  it('cumule par saison (année) et par culture, sans mélanger les unités', () => {
    const bilan = bilanRecoltes([
      r('2026-08-01', 1, 2),
      r('2027-07-01', 1, 0.1), r('2027-07-09', 1, 0.2), r('2027-07-09', 1, 3, 'piece'),
      r('2027-06-01', 2, 12, 'piece'),
      { type: 'semis', date: '2027-03-01', planteId: 1 },
    ])
    expect(bilan).toEqual([
      { saison: 2027, cultures: [{ planteId: 1, recoltes: 3, totaux: { kg: 0.3, piece: 3 } }, { planteId: 2, recoltes: 1, totaux: { piece: 12 } }] },
      { saison: 2026, cultures: [{ planteId: 1, recoltes: 1, totaux: { kg: 2 } }] },
    ])
  })

  it('est vide sans récolte', () => {
    expect(bilanRecoltes([])).toEqual([])
  })
})

describe('titre d\'une entrée et date lisible', () => {
  const nom = id => ({ 1: 'Tomate' }[id] ?? '')
  it('assemble action, plante et quantité', async () => {
    const { titreEntree, dateFr } = await import('./journal.js')
    expect(titreEntree({ type: 'recolte', planteId: 1, quantite: 2.5, unite: 'kg' }, nom)).toBe('Récolté · Tomate · 2,5 kg')
    expect(titreEntree({ type: 'arrosage', planteId: null, quantite: null, unite: null }, nom)).toBe('Arrosé')
    expect(titreEntree({ type: 'recolte', planteId: 1, quantite: 3, unite: 'piece' }, nom)).toBe('Récolté · Tomate · 3 pièce(s)')
    expect(dateFr('2026-07-09')).toBe('09/07/2026')
  })
})
