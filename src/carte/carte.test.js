import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/database'
import {
  URL_TUILES, HOTE_TUILES, ATTRIBUTION, lireCarteActive, activerCarte,
  capHautDuPlan, pointADistance, positionDepuisCarte,
} from './index.js'

beforeEach(async () => { for (const t of db.tables) await t.clear() })

describe('carte : réglage', () => {
  it('est désactivée par défaut, et seul true l\'active', async () => {
    expect(await lireCarteActive()).toBe(false)
    await activerCarte(true)
    expect(await lireCarteActive()).toBe(true)
    await activerCarte('oui')
    expect(await lireCarteActive()).toBe(false)
  })
})

describe('carte : tuiles et attribution', () => {
  it("utilise l'URL HTTPS exigée par la politique des tuiles OSM", () => {
    expect(URL_TUILES).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
    expect(HOTE_TUILES).toBe('https://tile.openstreetmap.org')
  })
  it("porte l'attribution OpenStreetMap et le lien de licence ODbL", () => {
    expect(ATTRIBUTION.texte).toBe('© OpenStreetMap contributors')
    expect(ATTRIBUTION.url).toBe('https://www.openstreetmap.org/copyright')
    expect(ATTRIBUTION.licence).toBe('ODbL')
  })
})

describe('carte : orientation', () => {
  // `nord` = angle dont le nord est tourné sur le plan (sens horaire, 0 = nord en haut)
  it('le haut du plan regarde au cap opposé', () => {
    expect(capHautDuPlan(0)).toBe(0)
    expect(capHautDuPlan(90)).toBe(270)
    expect(capHautDuPlan(270)).toBe(90)
    expect(capHautDuPlan(undefined)).toBe(0)
    expect(capHautDuPlan('45')).toBe(315)
  })
  it('place un point à une distance et un cap donnés', () => {
    const nord = pointADistance({ lat: 45, lon: 3 }, 0, 111_195)
    expect(nord.lat).toBeCloseTo(46, 2)
    expect(nord.lon).toBeCloseTo(3, 6)
    const est = pointADistance({ lat: 0, lon: 0 }, 90, 111_195)
    expect(est.lat).toBeCloseTo(0, 6)
    expect(est.lon).toBeCloseTo(1, 2)
  })
})

describe('carte : position choisie', () => {
  it('arrondit au micro-degré (environ 10 cm), comme la saisie manuelle', () => {
    expect(positionDepuisCarte({ lat: 45.12345678, lng: 3.98765432 })).toEqual({ lat: 45.123457, lon: 3.987654 })
  })
  it('ramène une longueur hors plage (carte répétée) dans -180 à 180', () => {
    expect(positionDepuisCarte({ lat: 10, lng: 183 }).lon).toBe(-177)
    expect(positionDepuisCarte({ lat: 10, lng: -190 }).lon).toBe(170)
  })
  it('refuse une latitude hors plage', () => {
    expect(positionDepuisCarte({ lat: 95, lng: 0 })).toBeNull()
    expect(positionDepuisCarte({ lat: NaN, lng: 0 })).toBeNull()
  })
})
