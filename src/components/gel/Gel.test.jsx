// @vitest-environment jsdom
// Saisie de la date de gel et invitation à la saisir (F1.7, #11).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SectionGel from './SectionGel'
import RappelGel from './RappelGel'
import { db } from '../../db/database'
import { enregistrerGel, lireGelEnregistre } from '../../gel'
import { violations } from '../../a11y/axe'

const ok = async c => expect(await violations(c)).toEqual([])

beforeEach(() => db.settings.clear())
afterEach(cleanup)

async function choisir(u, libelle, jour, mois) {
  await u.selectOptions(screen.getByLabelText(`${libelle} : jour`), String(jour))
  await u.selectOptions(screen.getByLabelText(`${libelle} : mois`), mois)
}

describe('saisie de la date de gel', () => {
  it('enregistre, puis permet de modifier', async () => {
    const u = userEvent.setup()
    const { container } = render(<SectionGel />)
    await screen.findByRole('heading', { name: 'Dates de gel' })
    await ok(container)
    await choisir(u, 'Dernière gelée, 1 année sur 2', 15, 'avril')
    await choisir(u, "Première gelée d'automne", 1, 'novembre')
    await u.click(screen.getByRole('button', { name: 'Enregistrer les dates de gel' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/15 avril/)
    expect(await lireGelEnregistre()).toEqual({
      derniere: { mediane: '04-15', quintile: null }, premiere: '11-01', risque: 'mediane',
    })
  })

  it('reprend les valeurs enregistrées', async () => {
    await enregistrerGel({ derniere: { mediane: '04-15', quintile: '05-02' }, premiere: null, risque: 'quintile' })
    render(<SectionGel />)
    expect((await screen.findByLabelText('Dernière gelée, 1 année sur 5 : mois')).value).toBe('5')
    expect(screen.getByLabelText(/Retenir la date « 1 année sur 5 »/).checked).toBe(true)
  })

  it('dit pourquoi la saisie est refusée et n\'enregistre rien', async () => {
    const u = userEvent.setup()
    render(<SectionGel />)
    await u.click(await screen.findByRole('button', { name: 'Enregistrer les dates de gel' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Saisir la date/)
    expect(await lireGelEnregistre()).toBeNull()
  })
})

describe('rappel sur les écrans qui dépendent du gel', () => {
  it('invite à saisir la date quand elle manque', async () => {
    const onSaisir = vi.fn()
    const u = userEvent.setup()
    const { container } = render(<RappelGel onSaisir={onSaisir} />)
    await u.click(await screen.findByRole('button', { name: 'Saisir ma date de gel' }))
    expect(onSaisir).toHaveBeenCalled()
    await ok(container)
  })

  it('rappelle la date retenue quand elle existe', async () => {
    await enregistrerGel({ derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' })
    render(<RappelGel onSaisir={() => {}} />)
    expect(await screen.findByText(/15 avril/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
