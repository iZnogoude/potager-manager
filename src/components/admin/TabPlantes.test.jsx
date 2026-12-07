// @vitest-environment jsdom
// Panneau d'administration du catalogue de plantes (F1.2, #9).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TabPlantes from './TabPlantes'
import TabSources from '../apropos/TabSources'
import { db } from '../../db/database'
import { synchroniserCatalogue } from '../../catalogue/catalogue'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])

beforeEach(async () => {
  await db.plantes.clear()
  await synchroniserCatalogue(db)
})
afterEach(cleanup)

async function ouvrirFiche(u, nom) {
  await u.click(await screen.findByRole('button', { name: `Voir la fiche ${nom}` }))
  return screen.findByRole('heading', { name: nom, level: 3 })
}

describe('liste du catalogue', () => {
  it('liste les 41 plantes et filtre par nom', async () => {
    const u = userEvent.setup()
    const { container } = render(<TabPlantes />)
    expect(await screen.findAllByRole('button', { name: /^Voir la fiche/ })).toHaveLength(41)
    await u.type(screen.getByLabelText('Chercher une plante'), 'chou')
    expect(screen.getAllByRole('button', { name: /^Voir la fiche/ }).map(b => b.textContent))
      .toEqual(['Chou de Bruxelles', 'Chou frisé (kale)', 'Chou pommé', 'Chou-fleur', 'Chou-rave'])
    await ok(container)
  })
})

describe('fiche d\'une plante', () => {
  it('affiche chaque valeur avec sa source et son niveau de preuve', async () => {
    const u = userEvent.setup()
    const { container } = render(<TabPlantes />)
    await ouvrirFiche(u, 'Tomate')
    const ligne = screen.getByRole('row', { name: /Mise en place/ })
    expect(ligne.textContent).toMatch(/Repiquer 1 à 2 semaines après la dernière gelée/)
    expect(ligne.textContent).toMatch(/UNH Extension/)
    expect(ligne.textContent).toMatch(/Reconnu/)
    expect(screen.getByRole('row', { name: /Coefficients culturaux/ }).textContent).toMatch(/FAO/)
    await ok(container)
  })

  it('nomme les lacunes au lieu de les combler', async () => {
    const u = userEvent.setup()
    render(<TabPlantes />)
    await ouvrirFiche(u, 'Basilic')
    expect(screen.getByRole('row', { name: /Espacement/ }).textContent).toMatch(/Non renseigné/)
  })

  it('dit « sans objet » pour le semis sous abri d\'un légume semé en place', async () => {
    const u = userEvent.setup()
    render(<TabPlantes />)
    await ouvrirFiche(u, 'Carotte')
    expect(screen.getByRole('row', { name: /Semis sous abri/ }).textContent).toMatch(/Sans objet/)
  })
})

describe('correction et ajout', () => {
  it('corrige une valeur, l\'affiche comme « votre saisie », puis rétablit la fiche', async () => {
    const u = userEvent.setup()
    const { container } = render(<TabPlantes />)
    await ouvrirFiche(u, 'Tomate')
    await u.click(screen.getByRole('button', { name: 'Corriger la fiche' }))
    await ok(container)
    const min = screen.getByLabelText('Espacement minimal (cm)')
    await u.clear(min); await u.type(min, '50')
    const max = screen.getByLabelText('Espacement maximal (cm)')
    await u.clear(max); await u.type(max, '70')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    const ligne = await screen.findByRole('row', { name: /Espacement/ })
    expect(ligne.textContent).toMatch(/50 à 70 cm/)
    expect(ligne.textContent).toMatch(/Votre saisie/)
    expect(ligne.textContent).toMatch(/Non sourcé/)
    // les autres valeurs gardent leur source
    expect(screen.getByRole('row', { name: /Mise en place/ }).textContent).toMatch(/Reconnu/)
    expect((await db.plantes.where('cle').equals('tomate').first()).modifie).toBe(true)

    await u.click(screen.getByRole('button', { name: 'Rétablir la fiche du catalogue' }))
    expect((await screen.findByRole('row', { name: /Espacement/ })).textContent).toMatch(/61 cm/)
  })

  it('refuse une saisie hors bornes avec un message clair', async () => {
    const u = userEvent.setup()
    render(<TabPlantes />)
    await ouvrirFiche(u, 'Tomate')
    await u.click(screen.getByRole('button', { name: 'Corriger la fiche' }))
    const min = screen.getByLabelText('Espacement minimal (cm)')
    await u.clear(min); await u.type(min, '-3')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Espacement/)
  })

  it('ajoute une plante du jardinier', async () => {
    const u = userEvent.setup()
    render(<TabPlantes />)
    await u.click(await screen.findByRole('button', { name: 'Ajouter une plante' }))
    await u.type(screen.getByLabelText('Nom'), 'Fève')
    await u.type(screen.getByLabelText('Famille botanique'), 'Fabacées')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('heading', { name: 'Fève', level: 3 })).toBeTruthy()
    const p = await db.plantes.where('nom').equals('Fève').first()
    expect([p.origine, p.famille]).toEqual(['jardinier', { valeur: 'Fabacées', source: 'jardinier' }])
  })

  it('retire une plante du catalogue puis la remet', async () => {
    const u = userEvent.setup()
    render(<TabPlantes />)
    await ouvrirFiche(u, 'Radis')
    await u.click(screen.getByRole('button', { name: 'Retirer du catalogue' }))
    await u.click(await screen.findByRole('button', { name: 'Confirmer le retrait' }))
    await screen.findByLabelText('Chercher une plante')
    expect(screen.queryByRole('button', { name: 'Voir la fiche Radis' })).toBeNull()
    await u.click(screen.getByLabelText('Afficher les plantes retirées'))
    await ouvrirFiche(u, 'Radis')
    await u.click(screen.getByRole('button', { name: 'Remettre dans le catalogue' }))
    expect((await db.plantes.where('cle').equals('radis').first()).retiree).toBeFalsy()
  })

  it('montre les anciennes valeurs d\'une plante sans source comme non sourcées', async () => {
    await db.plantes.add({ nom: 'Ail rose de Lautrec', famille: 'Alliacée', semisDebut: null, plantationDebut: 10, notes: 'IGP local', origine: 'jardinier' })
    const u = userEvent.setup()
    render(<TabPlantes />)
    await ouvrirFiche(u, 'Ail rose de Lautrec')
    expect(screen.getByRole('row', { name: /Famille/ }).textContent).toMatch(/Alliacée.*Non sourcé/)
    const anciennes = screen.getByRole('region', { name: /Anciennes données/ })
    expect(within(anciennes).getByText(/plantationDebut/)).toBeTruthy()
  })
})

describe('sources et crédits', () => {
  it('liste chaque source avec son niveau, ses droits et un lien qui ne transmet rien', async () => {
    const { container } = render(<TabSources />)
    const unh = screen.getByRole('heading', { name: /When to Plant Your Vegetable Garden/ }).closest('li')
    expect(unh.textContent).toMatch(/Reconnu/)
    expect(unh.textContent).toMatch(/tous droits réservés/)
    const lien = within(unh).getByRole('link')
    expect(lien.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(7)
    await ok(container)
  })
})
