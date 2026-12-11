// @vitest-environment jsdom
// Confidentialité (CDC §5, #38) : ouvrir l'application et s'en servir sans activer de
// fonction réseau ne doit produire AUCUNE requête, vers l'extérieur ou ailleurs.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { db, setSetting } from './db/database'
import { doublures } from './a11y/axe'

doublures()

const appels = []
const espion = nom => (...args) => { appels.push(`${nom} ${String(args[0]?.url ?? args[0])}`); return Promise.reject(new Error('réseau interdit')) }

beforeEach(async () => {
  appels.length = 0
  for (const t of db.tables) await t.clear()
  vi.stubGlobal('fetch', espion('fetch'))
  vi.stubGlobal('XMLHttpRequest', class { constructor() { appels.push('XMLHttpRequest') } open(m, u) { appels.push(`XHR ${u}`) } send() {} })
  vi.stubGlobal('WebSocket', class { constructor(u) { appels.push(`WebSocket ${u}`) } })
  vi.stubGlobal('EventSource', class { constructor(u) { appels.push(`EventSource ${u}`) } })
  navigator.sendBeacon = espion('sendBeacon')
  // une image ou un script créé dynamiquement avec une adresse externe serait aussi une requête
  const creer = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag, ...r) => {
    const el = creer(tag, ...r)
    if (['img', 'script', 'link', 'iframe'].includes(String(tag).toLowerCase())) {
      for (const attr of ['src', 'href']) {
        Object.defineProperty(el, attr, { set(v) { appels.push(`${tag}.${attr} ${v}`) }, get() { return '' } })
      }
    }
    return el
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('zéro requête sans fonction réseau activée', () => {
  it('assistant de départ parcouru jusqu’au bout', async () => {
    const u = userEvent.setup()
    render(<App />)
    await screen.findByRole('button', { name: /commencer|c'est parti|suivant/i })
    await u.click(screen.getByRole('button', { name: /commencer|c'est parti|suivant/i }))
    await u.type(screen.getByLabelText(/Nom de la propriété/), 'Test')
    await u.type(screen.getByLabelText(/Longueur/), '20')
    await u.type(screen.getByLabelText(/Largeur/), '10')
    expect(appels).toEqual([])
  })

  it('usage courant : plan, ajouts, arrosage, administration, sauvegarde', async () => {
    await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0 })
    await setSetting('wizardDone', true)
    const u = userEvent.setup()
    render(<App />)
    await u.click(await screen.findByRole('button', { name: 'Ajouter un objet' }))
    await u.click(screen.getByRole('button', { name: /Planche/ }))
    await u.click(await screen.findByRole('button', { name: 'Au jardin' }))
    await u.click(await screen.findByRole('button', { name: 'Arrosé' }))
    await u.click(screen.getByRole('button', { name: 'Noter' }))
    await screen.findByRole('status')
    await u.click(await screen.findByRole('button', { name: 'Arrosage' }))
    await u.click(screen.getByRole('button', { name: 'Administration' }))
    for (const onglet of document.querySelectorAll('.admin-nav-btn')) await u.click(onglet)
    expect(appels).toEqual([])
  })

  it('climat du terrain (F2.5) : ouvrir la page et autoriser la connexion n’envoie rien ; seul le bouton le fait', async () => {
    await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0, lat: 45.123456, lon: 1.987654 })
    await setSetting('wizardDone', true)
    const u = userEvent.setup()
    render(<App />)
    await u.click(await screen.findByRole('button', { name: 'Climat du terrain' }))
    await u.click(await screen.findByRole('checkbox', { name: /Autoriser la connexion à un service météo/ }))
    await screen.findByText(/latitude 45,1, longitude 2, arrondies à 0,1°/)
    expect(appels).toEqual([])
    await u.click(screen.getByRole('button', { name: "Lancer l'analyse" }))
    await screen.findByRole('alert')
    // une seule requête, vers l'hôte déclaré, avec seulement la position arrondie et la période
    expect(appels).toHaveLength(1)
    expect(appels[0]).toMatch(/^fetch https:\/\/archive-api\.open-meteo\.com\/v1\/archive\?latitude=45\.1&longitude=2&start_date=\d{4}-07-01&end_date=\d{4}-06-30&daily=temperature_2m_min%2Ctemperature_2m_max%2Cprecipitation_sum%2Cet0_fao_evapotranspiration%2Csoil_temperature_0_to_7cm_mean&timezone=auto$/)
  })
  it('carte (F2.1) : rien tant qu’elle est désactivée ; activée, seules des tuiles de l’hôte déclaré sont demandées', async () => {
    await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0, lat: 45.123456, lon: 1.987654 })
    await setSetting('wizardDone', true)
    const u = userEvent.setup()
    render(<App />)
    await u.click(await screen.findByRole('button', { name: 'Administration' }))
    const case_ = await screen.findByRole('checkbox', { name: /Afficher la carte OpenStreetMap/ })
    expect(case_.checked).toBe(false)
    expect(appels).toEqual([])
    await u.click(case_)
    await screen.findByRole('application', { name: /Carte OpenStreetMap/ })
    expect(document.querySelector('.info-badge code').textContent).toBe('tile.openstreetmap.org')
    await vi.waitFor(() => expect(appels.length).toBeGreaterThan(0))
    for (const a of appels) expect(a, a).toMatch(/^img\.src https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/)
    // désactivée de nouveau : la carte disparaît
    await u.click(case_)
    await vi.waitFor(() => expect(screen.queryByRole('application', { name: /Carte OpenStreetMap/ })).toBeNull())
  })
  it('climat, station Météo-France (F2.5) : rien avant le clic ; ensuite seul le numéro de département part', async () => {
    await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0, lat: 45.123456, lon: 1.987654 })
    await setSetting('wizardDone', true)
    await setSetting('climatActive', true)
    await setSetting('climatChoix', { source: 'meteo-france', departement: '31' })
    const u = userEvent.setup()
    render(<App />)
    await u.click(await screen.findByRole('button', { name: 'Climat du terrain' }))
    await screen.findByText(/Le numéro du département : 31/)
    expect(appels).toEqual([])
    await u.click(screen.getByRole('button', { name: "Lancer l'analyse" }))
    await screen.findByRole('alert')
    expect(appels).toEqual(['fetch https://meteofrance.s3.sbg.io.cloud.ovh.net/?list-type=2&prefix=data/synchro_ftp/BASE/QUOT/Q_31_'])
  })

})
