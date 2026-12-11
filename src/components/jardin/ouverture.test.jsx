// @vitest-environment jsdom
// Petit écran : l'application s'ouvre sur « Au jardin » ; grand écran : sur le plan (CDC F2.4, D11).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import App from '../../App'
import { db, setSetting } from '../../db/database'
import { doublures } from '../../a11y/axe'

doublures()

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0 })
  await setSetting('wizardDone', true)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const ecran = etroit => vi.stubGlobal('matchMedia', query => ({
  matches: etroit && query === '(max-width: 640px)', media: query,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
}))

describe('page d\'ouverture selon la taille de l\'écran', () => {
  it('téléphone : Au jardin', async () => {
    ecran(true)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Au jardin' })).toBeTruthy()
  })
  it('grand écran : le plan', async () => {
    ecran(false)
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Ajouter un objet' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Au jardin' })).toBeNull()
  })
})
