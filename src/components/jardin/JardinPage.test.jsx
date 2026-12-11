// @vitest-environment jsdom
// Écran « Au jardin » : saisie rapide au journal sur téléphone (CDC F2.4, #34).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import JardinPage from './JardinPage'
import { db } from '../../db/database'
import { aujourdhui } from '../../journal'
import { violations } from '../../a11y/axe'

let plancheId, tomateId

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  plancheId = await db.planches.add({ nom: 'Planche 1', largeurCm: 120, longueurCm: 300, x: 0, y: 0 })
  await db.planches.add({ nom: 'Planche 2', largeurCm: 120, longueurCm: 300, x: 200, y: 0 })
  tomateId = await db.plantes.add({ nom: 'Tomate', cle: 'tomate', origine: 'catalogue' })
  await db.plantes.add({ nom: 'Carotte', cle: 'carotte', origine: 'catalogue' })
})
afterEach(cleanup)

describe('Au jardin', () => {
  it('sans planche : renvoie vers le plan, sans formulaire', async () => {
    await db.planches.clear()
    render(<JardinPage />)
    expect(await screen.findByText(/Aucune planche/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Noter' })).toBeNull()
  })

  it('une récolte en quelques gestes : action, plante, quantité, Noter', async () => {
    const u = userEvent.setup()
    render(<JardinPage />)
    await u.click(await screen.findByRole('button', { name: 'Récolté' }))
    await u.selectOptions(screen.getByLabelText('Plante'), String(tomateId))
    await u.type(screen.getByLabelText('Quantité récoltée'), '2,5')
    await u.click(screen.getByRole('button', { name: 'Noter' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Noté : Récolté · Tomate · 2,5 kg sur Planche 1/)
    const [e] = await db.journal.toArray()
    expect(e).toMatchObject({ plancheId, type: 'recolte', planteId: tomateId, quantite: 2.5, unite: 'kg', date: aujourdhui() })
    // la note apparaît dans les dernières notes
    expect(within(screen.getByRole('list', { name: 'Dernières notes' })).getByText(/Récolté · Tomate · 2,5 kg/)).toBeTruthy()
  })

  it('un arrosage n\'a besoin d\'aucune plante, sur la planche choisie', async () => {
    const u = userEvent.setup()
    render(<JardinPage />)
    await u.selectOptions(await screen.findByLabelText('Planche'), 'Planche 2')
    await u.click(screen.getByRole('button', { name: 'Arrosé' }))
    await u.click(screen.getByRole('button', { name: 'Noter' }))
    await screen.findByRole('status')
    const [e] = await db.journal.toArray()
    expect(e).toMatchObject({ type: 'arrosage', planteId: null })
    expect(e.plancheId).not.toBe(plancheId)
  })

  it('refuse une récolte sans plante et le dit', async () => {
    const u = userEvent.setup()
    render(<JardinPage />)
    await u.click(await screen.findByRole('button', { name: 'Récolté' }))
    await u.click(screen.getByRole('button', { name: 'Noter' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Plante/)
    expect(await db.journal.count()).toBe(0)
  })

  it('l\'action choisie est annoncée (aria-pressed) et passe axe', async () => {
    const u = userEvent.setup()
    const { container } = render(<JardinPage />)
    const semis = await screen.findByRole('button', { name: 'Semé' })
    expect(semis.getAttribute('aria-pressed')).toBe('true')
    await u.click(screen.getByRole('button', { name: 'Arrosé' }))
    expect(semis.getAttribute('aria-pressed')).toBe('false')
    expect(await violations(container)).toEqual([])
  })
})
