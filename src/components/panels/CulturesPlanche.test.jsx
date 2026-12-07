// @vitest-environment jsdom
// Onglet Cultures d'une planche et alerte d'association (F1.1, F1.4, #12).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CulturesPlanche from './CulturesPlanche'
import { db } from '../../db/database'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])
let planches, tomate, fenouil

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  const base = { x: 0, y: 0, largeurCm: 100, longueurCm: 200 }
  await db.planches.add({ ...base, nom: 'Planche A' })
  await db.planches.add({ ...base, nom: 'Planche B', x: 150 })
  planches = await db.planches.toArray()
  tomate = await db.plantes.add({ nom: 'Tomate' })
  fenouil = await db.plantes.add({ nom: 'Fenouil' })
  await db.associations.add({
    relation: 'defavorable', niveau: 'tradition', mecanisme: 'allelopathie', affirmation: 'Le fenouil gêne la tomate.',
    plantes1Ids: [tomate], plantes2Ids: [fenouil], planteIds: [tomate, fenouil],
  })
})
afterEach(cleanup)

const rendre = () => render(<CulturesPlanche planche={planches[0]} planches={planches} />)

describe('onglet Cultures', () => {
  it('ajoute, modifie puis retire une culture', async () => {
    const u = userEvent.setup()
    const { container } = rendre()
    await u.selectOptions(await screen.findByLabelText('Plante'), 'Tomate')
    await u.clear(screen.getByLabelText('Saison (année)'))
    await u.type(screen.getByLabelText('Saison (année)'), '2027')
    await u.type(screen.getByLabelText('Quantité (plants)'), '4')
    await ok(container)
    await u.click(screen.getByRole('button', { name: 'Ajouter la culture' }))
    const ligne = await screen.findByRole('listitem')
    expect(ligne.textContent).toMatch(/Tomate.*2027.*4 plants/)
    await ok(container)

    await u.click(within(ligne).getByRole('button', { name: 'Modifier la culture Tomate 2027' }))
    await u.type(screen.getByLabelText('Surface (m²)'), '2')
    await u.click(screen.getByRole('button', { name: 'Enregistrer la culture' }))
    expect((await screen.findByText(/2 m²/)).textContent).toMatch(/4 plants/)
    expect(await db.cultures.count()).toBe(1)

    await u.click(screen.getByRole('button', { name: 'Retirer la culture Tomate 2027' }))
    expect(await screen.findByText('Aucune culture dans cette planche.')).toBeTruthy()
    expect(await db.cultures.count()).toBe(0)
  })

  it('avertit avant l\'ajout, avec le mécanisme et le niveau de preuve, depuis la planche voisine', async () => {
    const saison = new Date().getFullYear()
    await db.cultures.add({ plancheId: planches[1].id, planteId: fenouil, saison })
    const u = userEvent.setup()
    const { container } = rendre()
    await u.selectOptions(await screen.findByLabelText('Plante'), 'Tomate')
    const alerte = await screen.findByRole('status')
    expect(alerte.textContent).toMatch(/Fenouil.*planche voisine « Planche B »/)
    expect(alerte.textContent).toMatch(/Tradition/)
    expect(alerte.textContent).toMatch(/Selon la tradition \(non démontré\)/)
    expect(alerte.textContent).toMatch(/Mécanisme : allélopathie/)
    await ok(container)
  })

  it('garde l\'alerte sur la culture installée', async () => {
    await db.cultures.add({ plancheId: planches[0].id, planteId: fenouil, saison: 2027 })
    await db.cultures.add({ plancheId: planches[0].id, planteId: tomate, saison: 2027 })
    rendre()
    const lignes = await screen.findAllByRole('listitem')
    expect(lignes[0].textContent).toMatch(/dans cette planche/)
  })
})
