// @vitest-environment jsdom
// Onglet Journal d'une planche et bilan des récoltes (F1.10, #14).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import JournalPlanche from './JournalPlanche'
import RecoltesPage from '../recoltes/RecoltesPage'
import { db } from '../../db/database'
import { exporterDonnees, importerDonnees } from '../../db/sauvegarde'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])
let planche

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  const id = await db.planches.add({ nom: 'Planche A' })
  planche = await db.planches.get(id)
  await db.plantes.add({ nom: 'Tomate' })
})
afterEach(cleanup)

async function noterRecolte(u, quantite) {
  await u.selectOptions(await screen.findByLabelText('Action'), 'Récolté')
  await u.selectOptions(screen.getByLabelText('Plante'), 'Tomate')
  await u.type(screen.getByLabelText('Quantité récoltée'), quantite)
  await u.click(screen.getByRole('button', { name: 'Noter' }))
}

describe('journal d\'une planche', () => {
  it('note une récolte, l\'affiche puis la retire', async () => {
    const u = userEvent.setup()
    const { container } = render(<JournalPlanche planche={planche} />)
    await noterRecolte(u, '1,5')
    const ligne = await screen.findByRole('listitem')
    expect(ligne.textContent).toMatch(/Récolté.*Tomate.*1,5 kg/)
    expect((await db.journal.toArray())[0].plancheId).toBe(planche.id)
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Retirer l'entrée Récolté/ }))
    expect(await screen.findByText('Rien de noté sur cette planche.')).toBeTruthy()
  })

  it('refuse une récolte sans quantité', async () => {
    const u = userEvent.setup()
    render(<JournalPlanche planche={planche} />)
    await u.selectOptions(await screen.findByLabelText('Action'), 'Récolté')
    await u.selectOptions(screen.getByLabelText('Plante'), 'Tomate')
    await u.click(screen.getByRole('button', { name: 'Noter' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Quantité récoltée/)
    expect(await db.journal.count()).toBe(0)
  })
})

describe('page Récoltes', () => {
  it('montre le total par saison et par culture', async () => {
    const [tomate] = await db.plantes.toArray()
    for (const quantite of [1, 2.5]) {
      await db.journal.add({ plancheId: planche.id, planteId: tomate.id, type: 'recolte', date: '2027-08-01', quantite, unite: 'kg', note: '' })
    }
    const { container } = render(<RecoltesPage />)
    expect(await screen.findByRole('heading', { name: 'Saison 2027' })).toBeTruthy()
    expect(screen.getByRole('row', { name: /Tomate/ }).textContent).toMatch(/3,5 kg/)
    await ok(container)
  })
})

describe('sauvegarde', () => {
  it('exporte le journal et le réimporte en fusion avec ses liens', async () => {
    const [tomate] = await db.plantes.toArray()
    await db.journal.add({ plancheId: planche.id, planteId: tomate.id, type: 'recolte', date: '2027-08-01', quantite: 1, unite: 'kg', note: '' })
    const fichier = await exporterDonnees()
    expect(fichier.tables.journal).toHaveLength(1)
    await importerDonnees(fichier, 'fusionner')
    const [, copie] = await db.journal.toArray()
    expect(copie.plancheId).not.toBe(planche.id)
    expect((await db.planches.get(copie.plancheId)).nom).toBe('Planche A')
  })
})
