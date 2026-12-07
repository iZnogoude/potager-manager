// @vitest-environment jsdom
// Écran Calendrier (F1.3, #13) : invitation sans date de gel, filtres, décalage conservé.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CalendrierPage from './CalendrierPage'
import { db } from '../../db/database'
import { enregistrerGel } from '../../gel'
import { violations } from '../../a11y/axe'
import { aujourdhui } from '../../journal'

const ok = async c => expect(await violations(c)).toEqual([])
const annee = new Date().getFullYear()
const gel = { derniere: { mediane: '04-15', quintile: null }, premiere: '11-01', risque: 'mediane' }

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
  const a = await db.planches.add({ nom: 'Planche A' })
  const b = await db.planches.add({ nom: 'Planche B' })
  const tomate = await db.plantes.add({
    nom: 'Tomate',
    semisAbri: { semaines: { min: 6, max: 8 }, source: 'unh-calendrier' },
    miseEnPlace: { options: [{ mode: 'repiquage', semaines: { min: 1, max: 2 } }], source: 'unh-calendrier' },
    recolteJours: { min: 65, max: 65, depuis: 'repiquage', source: 'csu-720' },
  })
  const radis = await db.plantes.add({
    nom: 'Radis', miseEnPlace: { options: [{ mode: 'semis', semaines: { min: -4, max: -4 } }], source: 'unh-calendrier' },
  })
  await db.cultures.add({ plancheId: a, planteId: tomate, saison: annee })
  await db.cultures.add({ plancheId: b, planteId: radis, saison: annee })
})
afterEach(cleanup)

const rendre = (onSaisirGel = () => {}) => render(<CalendrierPage onSaisirGel={onSaisirGel} />)
// titres des lignes de la frise (le titre « À faire » n'en est pas une)
const titres = () => screen.queryAllByRole('article').map(a => within(a).getByRole('heading', { level: 3 }).textContent)
const fiche = async () => (await screen.findByRole('heading', { name: 'Tomate — Planche A' })).closest('article')

describe('écran Calendrier', () => {
  it('sans date de gel, invite à la saisir et ne calcule rien', async () => {
    const saisir = vi.fn()
    const u = userEvent.setup()
    const { container } = rendre(saisir)
    await u.click(await screen.findByRole('button', { name: 'Saisir ma date de gel' }))
    expect(saisir).toHaveBeenCalled()
    expect(titres()).toEqual([])
    await ok(container)
  })

  it('affiche les dates calculées et filtre par planche et par plante', async () => {
    await enregistrerGel(gel)
    const u = userEvent.setup()
    const { container } = rendre()
    expect((await fiche()).textContent).toMatch(/Repiquage : du 22 avril au 29 avril/)
    expect(titres()).toEqual(['Radis — Planche B', 'Tomate — Planche A'])
    await ok(container)
    await u.selectOptions(screen.getByLabelText('Planche'), 'Planche A')
    expect(titres()).toEqual(['Tomate — Planche A'])
    await u.selectOptions(screen.getByLabelText('Planche'), 'Toutes les planches')
    await u.selectOptions(screen.getByLabelText('Plante'), 'Radis')
    expect(titres()).toEqual(['Radis — Planche B'])
  })

  it('montre les repères d\'une plante sans culture', async () => {
    await enregistrerGel(gel)
    await db.cultures.clear()
    const u = userEvent.setup()
    rendre()
    expect(await screen.findByText(/Aucune culture/)).toBeTruthy()
    await u.selectOptions(screen.getByLabelText('Plante'), 'Tomate')
    expect(titres()).toEqual(['Tomate — repères du catalogue'])
  })

  it('conserve un décalage manuel et permet d\'y renoncer', async () => {
    await enregistrerGel(gel)
    const u = userEvent.setup()
    const { container } = rendre()
    await u.click(await screen.findByRole('button', { name: 'Ajuster les dates de Tomate — Planche A' }))
    const champ = screen.getByLabelText('Décaler : Repiquage (jours)')
    await u.clear(champ)
    await u.type(champ, '10')
    await ok(container)
    await u.click(screen.getByRole('button', { name: 'Enregistrer les décalages' }))
    await within(await fiche()).findByText(/du 2 mai au 9 mai/)
    cleanup()
    rendre()
    expect((await fiche()).textContent).toMatch(/décalé de \+10 jours/)
    await u.click(within(await fiche()).getByRole('button', { name: /Ajuster les dates/ }))
    await u.click(screen.getByRole('button', { name: 'Revenir aux dates calculées' }))
    await within(await fiche()).findByText(/du 22 avril au 29 avril/)
  })
})

describe('à faire', () => {
  it('une tâche disparaît dès qu\'elle est notée au journal', async () => {
    const jour = aujourdhui()
    const plancheId = await db.planches.add({ nom: 'Carré' })
    const planteId = await db.plantes.add({ nom: 'Mâche', miseEnPlace: { options: [{ mode: 'semis' }] } })
    await db.cultures.add({ plancheId, planteId, saison: Number(jour.slice(0, 4)), dateSemis: jour })
    await db.settings.add({ key: 'gel', value: { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' } })
    render(<CalendrierPage />)
    const section = await screen.findByRole('region', { name: 'À faire' })
    expect(section.textContent).toMatch(/Semer en place : Mâche — Carré/)
    await db.journal.add({ plancheId, planteId, type: 'semis', date: jour })
    await waitFor(() => expect(section.textContent).not.toMatch(/Mâche/))
  })
})
