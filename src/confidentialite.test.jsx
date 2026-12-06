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
    await u.click(await screen.findByRole('button', { name: 'Arrosage' }))
    await u.click(screen.getByRole('button', { name: 'Administration' }))
    for (const onglet of document.querySelectorAll('.admin-nav-btn')) await u.click(onglet)
    expect(appels).toEqual([])
  })
})
