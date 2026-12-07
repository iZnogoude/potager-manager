import { describe, it, expect } from 'vitest'
import CONSERVATION from './data/semences.json'
import PLANTES from './data/plantes.json'
import { dureeConservation, etatSemence, lireSemence } from './semences.js'
import { sourceDe } from './catalogue/catalogue.js'

const tomate = { cle: 'tomate', nom: 'Tomate' }
const basilic = { cle: 'basilic', nom: 'Basilic' }

describe('durée de conservation', () => {
  it('chaque durée vise une fiche du catalogue et une source connue', () => {
    const cles = new Set(PLANTES.plantes.map(p => p.cle))
    for (const cle of Object.keys(CONSERVATION.annees)) expect(cles.has(cle), cle).toBe(true)
    expect(sourceDe(CONSERVATION.source).niveau).toBe('reconnu')
  })

  it('reprend la table CSU', () => {
    expect(dureeConservation(tomate)).toBe(4)
    expect(dureeConservation({ cle: 'laitue' })).toBe(1)
    expect(dureeConservation({ cle: 'concombre' })).toBe(5)
  })

  it('reste inconnue sans source', () => {
    expect(dureeConservation(basilic)).toBeNull()
    expect(dureeConservation({ nom: 'Plante du jardinier' })).toBeNull()
  })
})

describe('alerte de péremption', () => {
  const etat = (plante, annee) => etatSemence({ annee }, plante, 2026)

  it('rien tant que la durée n’est pas atteinte', () => expect(etat(tomate, 2023)).toBeNull())
  it('prévient la dernière année', () => expect(etat(tomate, 2022)).toMatchObject({ niveau: 'derniere' }))
  it('signale les graines trop anciennes', () => {
    expect(etat(tomate, 2021)).toMatchObject({ niveau: 'depassee' })
    expect(etat(tomate, 2021).message).toMatch(/4 ans/)
  })
  it('jamais d’alerte sans durée sourcée ou sans année', () => {
    expect(etat(basilic, 1990)).toBeNull()
    expect(etat(tomate, null)).toBeNull()
  })
})

describe('saisie d’un lot', () => {
  const saisie = (autres) => ({ planteId: '3', variete: ' Marmande ', provenance: 'échange', annee: '2025', quantite: '20', unite: 'graines', ...autres })

  it('nettoie et convertit', () => {
    expect(lireSemence(saisie(), 2026)).toEqual({
      ok: true,
      valeur: { planteId: 3, variete: 'Marmande', provenance: 'échange', annee: 2025, quantite: 20, unite: 'graines' },
    })
  })
  it('année et quantité sont facultatives', () => {
    expect(lireSemence(saisie({ annee: '', quantite: '' }), 2026).valeur).toMatchObject({ annee: null, quantite: null, unite: null })
  })
  it('exige une plante', () => expect(lireSemence(saisie({ planteId: '' }), 2026).ok).toBe(false))
  it('refuse une année à venir', () => expect(lireSemence(saisie({ annee: '2027' }), 2026).message).toMatch(/Année/))
})
