// Restrictions d'eau, API VigiEau (F2.8, #31). Réponse enregistrée le 2026-12-11.
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/database'
import { obtenirRestrictions, enregistrerRestrictions, lireRestrictions, lireEauActive, activerEau } from './restrictions.js'
import trappes from '../climat/enregistrements/vigieau-78621.json'

const commune = { code: '78621', nom: 'Trappes' }
const repond = (corps, appels = [], status = 200) => async url => { appels.push(new URL(url)); return Response.json(corps, { status }) }

beforeEach(() => db.settings.clear())

describe('restrictions VigiEau', () => {
  it('seuls le code commune et le profil partent ; niveau et arrêté tels que publiés', async () => {
    const appels = []
    const r = await obtenirRestrictions({ commune, telecharger: repond(trappes, appels), maintenant: new Date('2026-12-11T10:00:00Z') })
    expect(appels[0].host).toBe('api.vigieau.gouv.fr')
    expect(Object.fromEntries(appels[0].searchParams)).toEqual({ commune: '78621', profil: 'particulier' })
    expect(r.zones.map(z => [z.type, z.niveau, z.usages.length])).toEqual([['AEP', 'vigilance', 10], ['SUP', 'vigilance', 12], ['SOU', 'vigilance', 11]])
    const aep = trappes.find(z => z.type === 'AEP')
    expect(r.zones[0].arrete).toEqual({
      url: aep.arrete.cheminFichier, cadre: aep.arrete.cheminFichierArreteCadre,
      debut: '2026-12-08', fin: '2026-12-31',
    })
    expect(r.obtenuLe).toBe('2026-12-11T10:00:00.000Z')
  })

  it('avec une position : coordonnées au millième à la place du code', async () => {
    const appels = []
    await obtenirRestrictions({ commune, position: { lat: 48.774333, lon: 2.009833 }, telecharger: repond([], appels) })
    expect(Object.fromEntries(appels[0].searchParams)).toEqual({ lat: '48.774', lon: '2.01', profil: 'particulier' })
  })

  it('commune à plusieurs zones (409) : erreur reconnaissable ; autres erreurs lisibles', async () => {
    await expect(obtenirRestrictions({ commune, telecharger: repond({}, [], 409) })).rejects.toMatchObject({ plusieursZones: true })
    await expect(obtenirRestrictions({ commune, telecharger: repond({}, [], 500) })).rejects.toThrow(/500/)
    await expect(obtenirRestrictions({ commune, telecharger: repond({}) })).rejects.toThrow(/inattendue/)
  })

  it('désactivées par défaut ; dernière réponse gardée', async () => {
    expect(await lireEauActive()).toBe(false)
    await activerEau(true)
    expect(await lireEauActive()).toBe(true)
    const r = await obtenirRestrictions({ commune, telecharger: repond(trappes) })
    await enregistrerRestrictions(r)
    expect(await lireRestrictions()).toEqual(r)
  })
})
