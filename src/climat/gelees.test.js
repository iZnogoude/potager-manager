// Indicateurs de gelée (CDC F2.5, §11 ; méthode validée par le mainteneur le 2026-12-07).
import { describe, it, expect } from 'vitest'
import { indicateursGel, indexSaison, jourMoisDeIndex } from './gelees.js'

// Série quotidienne d'une saison (1er juillet → 30 juin), Tmin à 5 °C sauf les jours donnés
function saison(anneeDebut, gels = {}) {
  const jours = []
  for (let d = new Date(Date.UTC(anneeDebut, 6, 1)); d < new Date(Date.UTC(anneeDebut + 1, 6, 1)); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10)
    jours.push({ date, tmin: gels[date] ?? 5 })
  }
  return jours
}

describe('calendrier de saison (juillet → juin, 29 février compté comme le 28)', () => {
  it('compte les jours depuis le 1er juillet sur une année de 365 jours', () => {
    expect(indexSaison('2023-07-01')).toBe(0)
    expect(indexSaison('2024-01-01')).toBe(184)
    expect(indexSaison('2024-02-29')).toBe(indexSaison('2023-02-28'))
    expect(indexSaison('2024-04-28')).toBe(indexSaison('2023-04-28'))
    expect(indexSaison('2024-06-30')).toBe(364)
  })
  it('rend la date jour/mois d’un rang', () => {
    expect(jourMoisDeIndex(0)).toBe('07-01')
    expect(jourMoisDeIndex(184)).toBe('01-01')
    expect(jourMoisDeIndex(364)).toBe('06-30')
  })
})

describe('indicateurs de gelée', () => {
  it('gel = Tmin ≤ 0 °C : 0 °C gèle, 0,1 °C non', () => {
    const r = indicateursGel(saison(2000, { '2001-03-10': 0, '2001-03-20': 0.1 }))
    expect(r.joursDeGelParAn).toBe(1)
    expect(r.derniere.extreme).toBe('03-10')
  })

  it('pas de médiane ni de quintile avec 15 années de gel ou moins ; extrême et nombre restent', () => {
    const jours = []
    for (let a = 2000; a < 2015; a++) jours.push(...saison(a, { [`${a + 1}-04-0${(a % 9) + 1}`]: -1 }))
    const r = indicateursGel(jours)
    expect(r.derniere.anneesAvecGel).toBe(15)
    expect(r.derniere.mediane).toBeNull()
    expect(r.derniere.quintile).toBeNull()
    expect(r.derniere.extreme).toBe('04-09')
    expect(r.saisons).toBe(15)
  })

  it('16 années de gel : médiane prudente et quintile au rang ⌈n/5⌉', () => {
    const jours = []
    // dernières gelées du 1er au 16 avril, premières gelées du 1er au 16 novembre
    for (let a = 2000; a < 2016; a++) {
      const j = String(a - 1999).padStart(2, '0')
      jours.push(...saison(a, { [`${a}-11-${j}`]: -2, [`${a + 1}-04-${j}`]: -1 }))
    }
    const r = indicateursGel(jours)
    // médiane de 16 : entre le 8 et le 9 → le plus tard au printemps, le plus tôt en automne
    expect(r.derniere.mediane).toBe('04-09')
    expect(r.premiere.mediane).toBe('11-08')
    // ⌈16/5⌉ = 4 : 4e plus tardive au printemps, 4e plus précoce en automne
    expect(r.derniere.quintile).toBe('04-13')
    expect(r.premiere.quintile).toBe('11-04')
    expect(r.derniere.extreme).toBe('04-16')
    expect(r.premiere.extreme).toBe('11-01')
  })

  it('année juillet-juin : une gelée de décembre et une de mars sont dans la même saison', () => {
    const r = indicateursGel(saison(2000, { '2000-12-15': -1, '2001-03-01': -1 }))
    expect(r.premiere.extreme).toBe('12-15')
    expect(r.derniere.extreme).toBe('03-01')
    expect(r.joursDeGelParAn).toBe(2)
  })

  it('saison sans gel : jours entre la dernière gelée et la première de la saison suivante', () => {
    const r = indicateursGel([
      ...saison(2000, { '2001-04-10': -1 }),
      ...saison(2001, { '2001-10-20': -1 }),
    ])
    // du 10 avril au 20 octobre 2001 : 193 jours d’écart, 192 jours sans gel
    expect(r.saisonSansGel).toEqual({ medianeJours: 192, annees: 1 })
  })

  it('une saison incomplète (jour manquant ou sans valeur) est écartée et comptée', () => {
    const trouee = saison(2001, { '2002-04-01': -1 })
    trouee[100].tmin = null
    const r = indicateursGel([...saison(2000, { '2001-04-05': -1 }), ...trouee, ...saison(2002).slice(1)])
    expect(r.saisons).toBe(1)
    expect(r.saisonsIncompletes).toBe(2)
    expect(r.derniere.anneesAvecGel).toBe(1)
  })
})
