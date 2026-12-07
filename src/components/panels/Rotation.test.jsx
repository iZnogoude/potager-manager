// @vitest-environment jsdom
// Alerte de rotation et historique sur une planche, cycle réglable (F1.6, #16).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CulturesPlanche from './CulturesPlanche'
import SectionRotation from '../admin/SectionRotation'
import { db } from '../../db/database'
import { lireCycle } from '../../rotation'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])
let planche

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  const id = await db.planches.add({ nom: 'Planche A' })
  planche = await db.planches.get(id)
  const solanacee = { famille: { valeur: 'Solanacées' }, groupeRotation: { valeur: 'solanacees' } }
  const tomate = await db.plantes.add({ nom: 'Tomate', ...solanacee })
  await db.plantes.add({ nom: 'Pomme de terre', ...solanacee })
  await db.cultures.add({ plancheId: id, planteId: tomate, saison: new Date().getFullYear() - 1 })
})
afterEach(cleanup)

describe('rotation sur une planche', () => {
  it('avertit avant l\'ajout et montre l\'historique des familles', async () => {
    const u = userEvent.setup()
    const { container } = render(<CulturesPlanche planche={planche} planches={[planche]} />)
    await u.selectOptions(await screen.findByLabelText('Plante'), 'Pomme de terre')
    const alerte = await screen.findByRole('status')
    expect(alerte.textContent).toMatch(/Retour trop tôt.*Solanacées.*Tomate/)
    expect(alerte.textContent).toMatch(/RHS/)
    const historique = screen.getByRole('region', { name: 'Historique de la planche' })
    expect(historique.textContent).toMatch(/Solanacées \(Tomate\)/)
    await ok(container)
  })

  it('le cycle de 4 ans se choisit et s\'enregistre', async () => {
    const u = userEvent.setup()
    const { container } = render(<SectionRotation />)
    await u.selectOptions(await screen.findByLabelText('Cycle de rotation'), '4')
    await waitFor(async () => expect(await lireCycle()).toBe(4))
    await ok(container)
  })
})
