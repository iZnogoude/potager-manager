// @vitest-environment jsdom
// Fiches fruitiers et vivaces (CDC F2.9, #36) : page du catalogue et arbre du plan relié.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import FruitiersPage from './FruitiersPage'
import RightPanel from '../panels/RightPanel'

let contexte
vi.mock('../../AppContext', () => ({ useApp: () => contexte }))

const donnees = (arbres, selectedObj = null) => ({
  terrain: { nom: 'Test', longueur: 20, largeur: 10, nord: 0 }, niveaux: [], planches: [], arbres,
  cuves: [], poulailler: null, connexions: [], secteurs: [], selectedObj,
  selectObject: () => {}, reloadTerrain: async () => {},
})

afterEach(cleanup)

describe('page Fruitiers et vivaces', () => {
  it('range les fiches en trois groupes', () => {
    contexte = donnees([])
    render(<FruitiersPage />)
    for (const titre of ['Arbres fruitiers', 'Petits fruits', 'Aromatiques et légumes vivaces']) {
      expect(screen.getByRole('heading', { name: titre })).toBeTruthy()
    }
    expect(screen.getByText('Pommier')).toBeTruthy()
    expect(screen.getByText('Rhubarbe')).toBeTruthy()
  })

  it('montre chaque valeur avec son niveau de preuve, les porte-greffes et l’avis divergent', () => {
    contexte = donnees([])
    render(<FruitiersPage />)
    const prunier = screen.getByText('Prunier').closest('details')
    expect(within(prunier).getAllByText('Reconnu').length).toBeGreaterThan(0)
    expect(within(prunier).getByText('Pixy')).toBeTruthy()
    expect(within(prunier).getByText('Avis divergent')).toBeTruthy()
  })

  it('nomme la lacune d’une rubrique vide', () => {
    contexte = donnees([])
    render(<FruitiersPage />)
    const menthe = screen.getByText('Menthe').closest('details')
    expect(within(menthe).getByText(/Espacement absent/)).toBeTruthy()
  })

  it('relie les arbres du plan à leur fiche', () => {
    contexte = donnees([{ id: 1, essence: 'Pommier Reine des reinettes' }, { id: 2, essence: 'Chêne' }])
    render(<FruitiersPage />)
    const vos = screen.getByRole('region', { name: 'Vos arbres du plan' })
    expect(within(vos).getByText(/Pommier Reine des reinettes/).textContent).toMatch(/fiche Pommier/)
    expect(within(vos).getByText(/Chêne/).textContent).toMatch(/aucune fiche/)
  })
})

describe('éditeur d’arbre du plan', () => {
  it('affiche la fiche de l’essence et suit la saisie', () => {
    const arbre = { id: 7, type: 'arbre', essence: 'Cerisier', hauteurCm: 500, rayonCouronneM: 2 }
    contexte = donnees([arbre], { type: 'arbre', id: 7 })
    render(<RightPanel />)
    expect(screen.getByText('Fiche : Cerisier')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Essence', { selector: 'label input' }), { target: { value: 'Noyer' } })
    expect(screen.queryByText(/Fiche :/)).toBeNull()
    expect(screen.getByText(/Aucune fiche pour cette essence/)).toBeTruthy()
  })

  it('propose les noms des fiches à la saisie', () => {
    const arbre = { id: 7, type: 'arbre', essence: '', hauteurCm: 500, rayonCouronneM: 2 }
    contexte = donnees([arbre], { type: 'arbre', id: 7 })
    const { container } = render(<RightPanel />)
    const options = [...container.querySelectorAll('datalist option')].map(o => o.value)
    expect(options).toContain('Pommier')
    expect(options).toContain('Figuier')
  })
})
