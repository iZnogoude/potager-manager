// @vitest-environment jsdom
// Écran Climat du terrain, 1 : gelées Open-Meteo (F2.5, #26).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClimatPage from './ClimatPage'
import { db, setSetting, getSetting } from '../../db/database'
import { violations } from '../../a11y/axe'
import enregistrement from '../../climat/enregistrements/open-meteo-48.8-2.0-1994-2024.json'


beforeEach(async () => {
  await db.settings.clear()
  await db.climat.clear()
})
afterEach(cleanup)

describe('page Climat du terrain', () => {
  it('désactivée par défaut : rien ne part, le bouton reste inactif', async () => {
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833 })
    const appels = []
    const { container } = render(<ClimatPage telecharger={async url => { appels.push(url); return enregistrement }} />)
    const case_ = await screen.findByRole('checkbox', { name: /Autoriser la connexion à Open-Meteo/ })
    expect(case_.checked).toBe(false)
    expect(screen.getByRole('button', { name: "Lancer l'analyse" }).disabled).toBe(true)
    expect(screen.getByText('Aucune analyse enregistrée.')).toBeTruthy()
    expect(appels).toEqual([])
    expect(await violations(container)).toEqual([])
  })

  it('sans position du terrain : explique quoi faire, aucun envoi possible', async () => {
    await setSetting('climatActive', true)
    render(<ClimatPage telecharger={async () => { throw new Error('ne doit pas être appelé') }} />)
    expect(await screen.findByText(/Position du terrain non renseignée/)).toBeTruthy()
    expect(screen.getByRole('button', { name: "Lancer l'analyse" }).disabled).toBe(true)
  })

  it('montre ce qui part, lance l’analyse, affiche les résultats et l’attribution, reprend les dates', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833 })
    await setSetting('gel', { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' })
    const appels = []
    const { container } = render(<ClimatPage telecharger={async url => { appels.push(url); return enregistrement }} />)

    await user.click(await screen.findByRole('checkbox', { name: /Autoriser la connexion/ }))
    // écran d'information avant envoi
    expect(await screen.findByText(/latitude 48,8, longitude 2, arrondies à 0,1°/)).toBeTruthy()
    expect(screen.getByText('archive-api.open-meteo.com')).toBeTruthy()
    expect(screen.getByText(/Période : du 1er juillet \d{4} au 30 juin \d{4} \(30 saisons/)).toBeTruthy()
    expect(appels).toEqual([])

    await user.click(screen.getByRole('button', { name: "Lancer l'analyse" }))
    const table = await screen.findByRole('table', { name: /Dates de gelée/ })
    expect(appels).toHaveLength(1)
    expect(appels[0]).toMatch(/latitude=48\.8&longitude=2&/)
    const ligne = nom => within(table).getByRole('rowheader', { name: nom }).closest('tr')
    expect(ligne('Dernière gelée de printemps').textContent).toMatch(/9 avril.*17 avril.*28 avril.*30 sur 30/)
    expect(ligne("Première gelée d'automne").textContent).toMatch(/17 novembre.*3 novembre.*21 octobre/)
    expect(screen.getByText(/Estimation régionale, pas la vérité de votre jardin/)).toBeTruthy()
    expect(screen.getByText(/224 jours sans gel/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open-Meteo\.com, réanalyse ERA5/ }).getAttribute('href')).toBe('https://open-meteo.com/')
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeTruthy()
    expect(await db.climat.count()).toBe(1)

    await user.click(await screen.findByRole('button', { name: 'Reprendre ces dates' }))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(await getSetting('gel')).toEqual({ derniere: { mediane: '04-09', quintile: '04-17' }, premiere: '11-17', risque: 'mediane' })
    expect(await violations(container)).toEqual([])
  })

  it('affiche une erreur lisible si le service échoue, sans rien enregistrer', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { lat: 48.77, lon: 2.01 })
    await setSetting('climatActive', true)
    render(<ClimatPage telecharger={async () => ({ error: true, reason: 'Too many requests' })} />)
    await user.click(await screen.findByRole('button', { name: "Lancer l'analyse" }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Analyse impossible.*Too many requests/)
    expect(await db.climat.count()).toBe(0)
  })
})
