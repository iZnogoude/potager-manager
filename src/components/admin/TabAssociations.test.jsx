// @vitest-environment jsdom
// Écran de consultation des associations de plantes (F1.4, #10).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TabAssociations from './TabAssociations'
import { db } from '../../db/database'
import { synchroniserCatalogue } from '../../catalogue/catalogue'
import { synchroniserAssociations } from '../../catalogue/associations'
import ASSOCIATIONS from '../../data/associations.json'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])
const fiches = () => screen.getAllByRole('article')

beforeEach(async () => {
  await db.associations.clear()
  await db.plantes.clear()
  await synchroniserCatalogue(db)
  await synchroniserAssociations(db)
})
afterEach(cleanup)

describe('liste des associations', () => {
  it('montre tout le jeu sourcé, études d\'abord, et passe axe', async () => {
    const { container } = render(<TabAssociations />)
    await screen.findByText(`${ASSOCIATIONS.associations.length} associations`)
    expect(fiches()).toHaveLength(ASSOCIATIONS.associations.length)
    expect(fiches()[0].textContent).toMatch(/Prouvé/)
    expect(fiches().at(-1).textContent).toMatch(/Tradition/)
    await ok(container)
  })

  it('filtre par plante', async () => {
    const u = userEvent.setup()
    render(<TabAssociations />)
    await screen.findAllByRole('article')
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Basilic')
    expect(fiches()).toHaveLength(1)
    const basilic = fiches()[0]
    expect(within(basilic).getByRole('heading').textContent).toMatch(/Basilic.*Tomate/)
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Œillet d\'Inde')
    expect(fiches().map(f => f.textContent).join(' ')).toMatch(/nématodes/)
    expect(screen.getByText(/^\d+ associations? pour Œillet d'Inde$/)).toBeTruthy()
  })
})

describe('formulation', () => {
  it('ne présente jamais une tradition comme un fait', async () => {
    const u = userEvent.setup()
    render(<TabAssociations />)
    await screen.findAllByRole('article')
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Basilic')
    const basilic = fiches()[0]
    expect(basilic.textContent).toMatch(/Selon la tradition \(non démontré\) : le basilic et la tomate se protègent/)
    expect(basilic.textContent).toMatch(/Ce que montre la source : Démontré en essai/)
    expect(basilic.textContent).toMatch(/attraction d'auxiliaires/)
    for (const f of screen.getAllByRole('article')) {
      if (/Tradition/.test(within(f).getByTestId('niveau').textContent)) {
        expect(f.textContent, f.textContent).toMatch(/Selon la tradition \(non démontré\)/)
      }
    }
  })

  it('montre le mythe à écarter, le mécanisme absent et la source avec un lien qui ne transmet rien', async () => {
    const u = userEvent.setup()
    render(<TabAssociations />)
    await screen.findAllByRole('article')
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Trèfle')
    const trefle = fiches()[0]
    expect(trefle.textContent).toMatch(/Mythe : le trèfle protège les choux en masquant leur odeur/)
    const lien = within(trefle).getByRole('link')
    expect(lien.getAttribute('rel')).toBe('noopener noreferrer')
    expect(lien.getAttribute('target')).toBe('_blank')
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Pois')
    const franck = fiches().find(f => /Franck/.test(f.textContent))
    expect(franck.textContent).toMatch(/Mécanisme : non précisé par la source/)
  })

  it('donne une ancienne association du jardinier comme non sourcée', async () => {
    const tomate = (await db.plantes.where('cle').equals('tomate').first()).id
    await db.associations.add({ origine: 'jardinier', plante1: 'Tomate', plante2: 'Fenouil', type: 'mauvaise', raison: 'Mon observation', plantes1Ids: [tomate], plantes2Ids: [], planteIds: [tomate] })
    const u = userEvent.setup()
    render(<TabAssociations />)
    await screen.findAllByRole('article')
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Tomate')
    const perso = fiches().at(-1)
    expect(perso.textContent).toMatch(/Non sourcé : mon observation/)
    expect(within(perso).getByRole('heading').textContent).toMatch(/Tomate.*Fenouil/)
  })
})
