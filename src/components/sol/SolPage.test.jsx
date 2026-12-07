// @vitest-environment jsdom
// Écran Diagnostic du sol (F1.12, #23) et lien avec le choix de planche.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SolPage from './SolPage'
import ConseilSol from './ConseilSol'
import { db } from '../../db/database'
import { violations } from '../../a11y/axe'

beforeEach(async () => { await db.sol.clear() })
afterEach(cleanup)

describe('page Diagnostic du sol', () => {
  it('présente les méthodes de test, sourcées, et passe axe', async () => {
    const { container } = render(<SolPage />)
    await screen.findByRole('heading', { name: 'Diagnostic du sol' })
    for (const titre of ['Texture : test du boudin (au toucher)', 'Texture : test du bocal (facultatif)', 'pH', 'Drainage : trou de 30 cm', 'Drainage : fosse de 60 cm (complément)']) {
      expect(screen.getByText(titre, { selector: 'summary' })).toBeTruthy()
    }
    expect(screen.getAllByRole('link', { name: /FAO GSP/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /UC IPM/ }).length).toBeGreaterThan(0)
    expect(screen.getByText('Aucun diagnostic noté.')).toBeTruthy()
    expect(await violations(container)).toEqual([])
  })

  it('enregistre un diagnostic et affiche sa lecture et ses conseils pour les planches', async () => {
    const u = userEvent.setup()
    const { container } = render(<SolPage />)
    const form = await screen.findByRole('form', { name: 'Nouveau diagnostic' })
    const f = within(form)
    await u.clear(f.getByLabelText('Date'))
    await u.type(f.getByLabelText('Date'), '2026-03-01')
    await u.selectOptions(f.getByLabelText('La terre forme-t-elle une boule ?'), 'oui')
    await u.selectOptions(f.getByLabelText('Forme-t-elle un ruban ?'), 'oui')
    await u.type(f.getByLabelText('Longueur du ruban (cm)'), '6')
    await u.selectOptions(f.getByLabelText('Au toucher'), 'neutre')
    await u.type(f.getByLabelText('pH mesuré'), '6,5')
    await u.selectOptions(f.getByLabelText('Couche imperméable sous la terre ?'), 'oui')
    await u.click(f.getByRole('button', { name: 'Enregistrer' }))

    const fiche = await screen.findByRole('article')
    expect(fiche.textContent).toMatch(/Argile/)
    expect(fiche.textContent).toMatch(/modérément acide/i)
    expect(fiche.textContent).toMatch(/bacs surélevés peuvent être nécessaires/)
    expect(within(fiche).getAllByRole('link', { name: /RHS, Gardening on wet soils/ }).length).toBeGreaterThan(0)
    expect(await db.sol.count()).toBe(1)
    expect(await violations(container)).toEqual([])
  })

  it('refuse une saisie vide avec un message', async () => {
    const u = userEvent.setup()
    render(<SolPage />)
    const form = await screen.findByRole('form', { name: 'Nouveau diagnostic' })
    await u.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/au moins un/)
    expect(await db.sol.count()).toBe(0)
  })
})

describe('conseil sol dans l\'éditeur de planche', () => {
  it('sans diagnostic : invite à en faire un', async () => {
    render(<ConseilSol zone={1} />)
    expect(await screen.findByText(/Aucun diagnostic du sol/)).toBeTruthy()
  })

  it('reprend le diagnostic de la zone, sinon du terrain entier, et signale le type de planche conseillé', async () => {
    await db.sol.add({ date: '2026-03-01', zone: null, nappeHaute: true })
    await db.sol.add({ date: '2026-04-01', zone: 2, boule: false })
    render(<ConseilSol zone={1} type="pleine-terre" />)
    expect(await screen.findByText(/terrain entier/)).toBeTruthy()
    expect(screen.getByText(/Nappe haute/)).toBeTruthy()
    expect(screen.getByText(/conseille plutôt un bac surélevé/)).toBeTruthy()
    cleanup()
    render(<ConseilSol zone={2} type="pleine-terre" />)
    expect(await screen.findByText(/Texture grossière \(sableuse\) : la matière organique/)).toBeTruthy()
  })
})
