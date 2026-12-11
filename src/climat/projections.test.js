// Projections de jours très chauds, Météo-France Climadiag Commune (F2.5, #29).
// Réponses enregistrées le 2026-12-11 sur tabular-api.data.gouv.fr.
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/database'
import { chercherCommunes, obtenirProjections, enregistrerProjections, lireProjections } from './index.js'
import recherche from './enregistrements/climadiag-recherche-trappes.json'
import trappes from './enregistrements/climadiag-78621.json'

const repond = (corps, appels = []) => async url => { appels.push(new URL(url)); return Response.json(corps) }

beforeEach(() => db.settings.clear())

describe('projections Climadiag', () => {
  it('cherche une commune par son nom : seul le nom part', async () => {
    const appels = []
    const communes = await chercherCommunes(' trappes ', { telecharger: repond(recherche, appels) })
    expect(communes).toEqual([{ code: '78621', nom: 'Trappes' }])
    expect(appels[0].host).toBe('tabular-api.data.gouv.fr')
    expect(appels[0].searchParams.get('libelle_commune__contains')).toBe('trappes')
  })

  it('refuse un nom de moins de 2 lettres sans rien envoyer', async () => {
    const appels = []
    await expect(chercherCommunes(' a ', { telecharger: repond(recherche, appels) })).rejects.toThrow(/2 lettres/)
    expect(appels).toEqual([])
  })

  it('lit la référence puis les trois horizons avec leurs fourchettes', async () => {
    const p = await obtenirProjections({ code: '78621', nom: 'Trappes' }, { telecharger: repond(trappes), maintenant: new Date('2026-12-11T10:00:00Z') })
    expect(p.commune).toEqual({ code: '78621', nom: 'Trappes' })
    expect(p.reference).toBe(0)
    expect(p.horizons).toEqual([
      { annee: 2030, basse: 0, mediane: 2, haute: 3 },
      { annee: 2050, basse: 1, mediane: 3, haute: 4 },
      { annee: 2100, basse: 3, mediane: 6, haute: 8 },
    ])
    expect(p.obtenuLe).toBe('2026-12-11T10:00:00.000Z')
  })

  it('commune sans projection ou réponse inattendue : erreur lisible', async () => {
    const commune = { code: '99999', nom: 'Nulle' }
    await expect(obtenirProjections(commune, { telecharger: repond({ data: [] }) })).rejects.toThrow(/pas de projection/i)
    await expect(obtenirProjections(commune, { telecharger: repond({}) })).rejects.toThrow(/inattendue/)
    await expect(obtenirProjections(commune, { telecharger: async () => new Response('', { status: 503 }) })).rejects.toThrow(/503/)
  })

  it('gardées sur l’appareil pour la consultation hors ligne', async () => {
    expect(await lireProjections()).toBeNull()
    const p = await obtenirProjections({ code: '78621', nom: 'Trappes' }, { telecharger: repond(trappes) })
    await enregistrerProjections(p)
    expect(await lireProjections()).toEqual(p)
  })
})
