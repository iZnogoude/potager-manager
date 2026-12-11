// @vitest-environment jsdom
// Panneau de droite du plan : l'orientation du nord affichée est celle du terrain.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import RightPanel from './RightPanel'

let contexte
vi.mock('../../AppContext', () => ({ useApp: () => contexte }))

const donnees = terrain => ({
  terrain, niveaux: [], planches: [], arbres: [], cuves: [], poulailler: null, connexions: [],
  secteurs: [], selectedObj: null, selectObject: () => {}, reloadTerrain: async () => {},
})

afterEach(cleanup)

describe('orientation du nord', () => {
  it('suit le terrain quand il arrive après le panneau (démarrage de l’application)', () => {
    contexte = donnees(null) // le terrain se charge après l'affichage du plan
    const { rerender } = render(<RightPanel />)
    contexte = donnees({ nom: 'Test', longueur: 20, largeur: 10, nord: 144 })
    rerender(<RightPanel />)
    expect(screen.getByRole('slider', { name: 'Angle du Nord en degrés' }).value).toBe('144')
    expect(screen.getByText('144°')).toBeTruthy()
  })
})
