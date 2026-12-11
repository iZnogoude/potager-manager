// @vitest-environment jsdom
// Écran Chaleur et sécheresse (F1.13, #25).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import ChaleurPage from './ChaleurPage'
import { db } from '../../db/database'
import { violations } from '../../a11y/axe'

beforeEach(async () => { await db.plantes.clear() })
afterEach(cleanup)

describe('page Chaleur et sécheresse', () => {
  it('présente les conseils par thème, avec niveau de preuve et sources, et passe axe', async () => {
    const { container } = render(<ChaleurPage />)
    await screen.findByRole('heading', { name: 'Chaleur et sécheresse' })
    for (const t of ['Arrosage', 'Ombrage', 'Paillage', 'Autres gestes']) {
      expect(screen.getByRole('heading', { name: t })).toBeTruthy()
    }
    const mythe = screen.getByText(/Des gouttes d'eau au soleil brûlent les feuilles/).closest('li')
    expect(within(mythe).getByText('Mythe')).toBeTruthy()
    expect(within(mythe).getByRole('link', { name: 'Egri et al. 2010' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /RHS, Watering Plants Wisely/ }).length).toBeGreaterThan(0)
    expect(screen.getByText(/alertes de chaleur/)).toBeTruthy()
    expect(await violations(container)).toEqual([])
  })

  it('affiche la tolérance des plantes cultivées : seuil sourcé pour la tomate, lacune ailleurs', async () => {
    await db.plantes.bulkAdd([
      { nom: 'Tomate', cle: 'tomate', origine: 'catalogue' },
      { nom: 'Poivron', cle: 'poivron', origine: 'catalogue' },
      { nom: 'Laitue', cle: 'laitue', origine: 'catalogue' },
      { nom: 'Ma plante', origine: 'jardinier' },
    ])
    const { container } = render(<ChaleurPage />)
    const table = await screen.findByRole('table', { name: 'Tolérance à la chaleur par plante' })
    const ligne = nom => within(table).getByRole('rowheader', { name: nom }).closest('tr')
    await within(table).findByRole('rowheader', { name: 'Tomate' })
    expect(ligne('Tomate').textContent).toMatch(/30 °C/)
    expect(within(ligne('Tomate')).getAllByRole('link', { name: /AHDB/ }).length).toBeGreaterThan(0)
    expect(ligne('Poivron').textContent).toMatch(/Lacune/)
    expect(ligne('Poivron').textContent).toMatch(/Chute des fleurs/)
    expect(ligne('Laitue').textContent).toMatch(/Lacune/)
    expect(ligne('Ma plante').textContent).toMatch(/Lacune/)
    expect(await violations(container)).toEqual([])
  })
})
