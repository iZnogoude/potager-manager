// Météo à venir et alertes (F2.3, #30). Réponse enregistrée le 2026-12-11.
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/database'
import { alertesMeteo, obtenirPrevisions, enregistrerPrevisions, lirePrevisions, lireMeteoActive, activerMeteo } from './index.js'
import reponse from '../climat/enregistrements/open-meteo-prevision-48.8-2.0.json'

const jour = (date, tmin, tmax, pluie) => ({ date, tmin, tmax, pluie })

beforeEach(() => db.settings.clear())

describe('alertes', () => {
  it('gel à 0 °C ou moins, chaleur à 32 °C ou plus, pluie à 20 mm ou plus, dans l’ordre des jours', () => {
    expect(alertesMeteo([
      jour('2026-07-01', 15, 31.9, 19.9),
      jour('2026-07-02', 0.1, 32, 20),
      jour('2026-07-03', 0, 20, 0),
    ])).toEqual([
      { type: 'chaleur', date: '2026-07-02', valeur: 32 },
      { type: 'pluie', date: '2026-07-02', valeur: 20 },
      { type: 'gel', date: '2026-07-03', valeur: 0 },
    ])
  })

  it('une valeur absente ne déclenche rien', () => {
    expect(alertesMeteo([jour('2026-07-01', null, null, null)])).toEqual([])
  })
})

describe('prévisions', () => {
  it('seule la position arrondie part, vers Open-Meteo', async () => {
    const appels = []
    const p = await obtenirPrevisions({
      position: { lat: 48.774333, lon: 2.009833 },
      telecharger: async url => { appels.push(new URL(url)); return Response.json(reponse) },
      maintenant: new Date('2026-12-11T10:00:00Z'),
    })
    expect(appels).toHaveLength(1)
    expect(appels[0].host).toBe('api.open-meteo.com')
    expect([...appels[0].searchParams.keys()].sort()).toEqual(['daily', 'forecast_days', 'latitude', 'longitude', 'timezone'])
    expect(appels[0].searchParams.get('latitude')).toBe('48.8')
    expect(appels[0].searchParams.get('longitude')).toBe('2')
    expect(p.jours).toHaveLength(7)
    expect(p.jours[0]).toEqual({ date: '2026-12-11', tmin: 2.5, tmax: 8.8, pluie: 1.6 })
    expect(p.obtenuLe).toBe('2026-12-11T10:00:00.000Z')
  })

  it('erreurs lisibles', async () => {
    const position = { lat: 48.8, lon: 2 }
    await expect(obtenirPrevisions({ position: {} })).rejects.toThrow(/position/)
    await expect(obtenirPrevisions({ position, telecharger: async () => Response.json({ error: true, reason: 'Trop de requêtes' }, { status: 429 }) })).rejects.toThrow(/Trop de requêtes/)
    await expect(obtenirPrevisions({ position, telecharger: async () => Response.json({}) })).rejects.toThrow(/inattendue/)
  })

  it('désactivées par défaut ; la dernière prévision est gardée', async () => {
    expect(await lireMeteoActive()).toBe(false)
    await activerMeteo(true)
    expect(await lireMeteoActive()).toBe(true)
    expect(await lirePrevisions()).toBeNull()
    const p = { jours: [], obtenuLe: '2026-12-11T10:00:00.000Z' }
    await enregistrerPrevisions(p)
    expect(await lirePrevisions()).toEqual(p)
  })
})
