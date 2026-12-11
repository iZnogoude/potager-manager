// @vitest-environment jsdom
// Écran Météo à venir (F2.3, #30).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MeteoPage from './MeteoPage'
import { db, setSetting, getSetting } from '../../db/database'
import { violations } from '../../a11y/axe'

const reponse = (tmin, tmax, pluie) => Response.json({
  daily: { time: ['2026-07-10'], temperature_2m_min: [tmin], temperature_2m_max: [tmax], precipitation_sum: [pluie] },
})
const maintenant = new Date('2026-07-10T08:00:00')

beforeEach(async () => {
  await db.settings.clear()
  await db.cultures.clear()
  await db.plantes.clear()
})
afterEach(cleanup)

describe('page Météo à venir', () => {
  it('désactivée par défaut : rien ne part', async () => {
    await setSetting('terrain', { lat: 48.774333, lon: 2.009833 })
    const appels = []
    const { container } = render(<MeteoPage telecharger={async u => { appels.push(u); return reponse(1, 2, 0) }} maintenant={maintenant} />)
    const case_ = await screen.findByRole('checkbox', { name: /Autoriser les prévisions/ })
    expect(case_.checked).toBe(false)
    expect(screen.getByText('api.open-meteo.com')).toBeTruthy()
    expect(screen.getByText(/latitude 48,8, longitude 2, arrondies/)).toBeTruthy()
    expect(appels).toEqual([])
    expect(await violations(container)).toEqual([])
  })

  it('activée : alertes, crédit, lien vers les conseils et plantes au-delà de leur seuil', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { lat: 48.774333, lon: 2.009833 })
    const planteId = await db.plantes.add({ nom: 'Tomate', cle: 'tomate', origine: 'catalogue' })
    await db.cultures.add({ plancheId: 1, planteId, saison: 2026 })
    let conseils = 0
    const { container } = render(
      <MeteoPage telecharger={async () => reponse(-1, 34, 25)} maintenant={maintenant} onConseils={() => conseils++} />)
    await user.click(await screen.findByRole('checkbox', { name: /Autoriser les prévisions/ }))
    expect(await screen.findByText(/Gel : 10 juillet, -1 °C/)).toBeTruthy()
    expect(screen.getByText(/Chaleur : 10 juillet, 34 °C/)).toBeTruthy()
    expect(screen.getByText(/Fortes pluies : 10 juillet, 25 mm/)).toBeTruthy()
    expect(await screen.findByText(/Tomate : seuil de 30 °C atteint/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Prévisions : Open-Meteo.com' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Voir les conseils chaleur et sécheresse' }))
    expect(conseils).toBe(1)
    expect((await getSetting('meteoPrevisions')).jours).toHaveLength(1)
    expect(await violations(container)).toEqual([])
  })

  it('hors ligne : dit l’échec et montre la dernière prévision enregistrée', async () => {
    await setSetting('terrain', { lat: 48.8, lon: 2 })
    await setSetting('meteoActive', true)
    await setSetting('meteoPrevisions', { jours: [{ date: '2026-07-11', tmin: 12, tmax: 22, pluie: 0 }], obtenuLe: '2026-07-09T08:00:00.000Z' })
    render(<MeteoPage telecharger={async () => { throw new Error('réseau indisponible') }} maintenant={maintenant} />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/réseau indisponible/)
    expect(screen.getByText(/Aucune alerte/)).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: '11 juillet' })).toBeTruthy()
  })
})
