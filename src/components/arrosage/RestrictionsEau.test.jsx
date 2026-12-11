// @vitest-environment jsdom
// Restrictions d'eau sur la page Arrosage (F2.8, #31).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RestrictionsEau from './RestrictionsEau'
import { db, setSetting, getSetting } from '../../db/database'
import { violations } from '../../a11y/axe'
import trappes from '../../climat/enregistrements/vigieau-78621.json'
import recherche from '../../climat/enregistrements/climadiag-recherche-trappes.json'

beforeEach(() => db.settings.clear())
afterEach(cleanup)

const service = (appels, vigieau) => async url => {
  appels.push(url)
  return url.includes('tabular-api') ? Response.json(recherche) : vigieau(url)
}

describe('restrictions d’eau', () => {
  it('désactivées par défaut : rien ne part', async () => {
    const appels = []
    const { container } = render(<RestrictionsEau telecharger={service(appels, () => Response.json([]))} />)
    expect((await screen.findByRole('checkbox', { name: /Autoriser la consultation de VigiEau/ })).checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Chercher la commune' }).disabled).toBe(true)
    expect(appels).toEqual([])
    expect(await violations(container)).toEqual([])
  })

  it('commune choisie : niveau, arrêté, mesures et lien ; aucune conclusion sur l’eau de pluie', async () => {
    const user = userEvent.setup()
    const appels = []
    const { container } = render(<RestrictionsEau telecharger={service(appels, () => Response.json(trappes))} />)
    await user.click(await screen.findByRole('checkbox', { name: /Autoriser la consultation de VigiEau/ }))
    await user.type(screen.getByRole('textbox', { name: /Nom de la commune/ }), 'trappes')
    await user.click(screen.getByRole('button', { name: 'Chercher la commune' }))
    await user.click(await screen.findByRole('button', { name: 'Trappes (78)' }))
    expect(await screen.findByRole('heading', { name: /Eau potable \(réseau\) : Vigilance/ })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /Arrêté en vigueur/ })[0].getAttribute('href')).toBe(trappes[0].arrete.cheminFichier)
    expect(screen.getAllByText(/Alimentation des fontaines/).length).toBe(3)
    expect(screen.getByText(/ne dit pas si votre eau de pluie stockée est concernée/)).toBeTruthy()
    expect((await getSetting('eauRestrictions')).commune.code).toBe('78621')
    expect(await violations(container)).toEqual([])
  })

  it('commune à plusieurs zones : propose d’envoyer la position, sans le faire seul', async () => {
    const user = userEvent.setup()
    await setSetting('eauActive', true)
    await setSetting('terrain', { lat: 48.774333, lon: 2.009833 })
    await setSetting('climatProjections', { commune: { code: '78621', nom: 'Trappes' }, horizons: [] })
    const appels = []
    render(<RestrictionsEau telecharger={service(appels, url => url.includes('commune=') ? Response.json({}, { status: 409 }) : Response.json([]))} />)
    await user.click(await screen.findByRole('button', { name: 'Voir les restrictions à Trappes' }))
    const bouton = await screen.findByRole('button', { name: /Envoyer la position du terrain/ })
    expect(appels).toHaveLength(1)
    await user.click(bouton)
    expect(await screen.findByText(/VigiEau ne renvoie aucune zone/)).toBeTruthy()
    expect(appels[1]).toMatch(/lat=48\.774&lon=2\.01/)
  })
})
