import { describe, it, expect, beforeEach } from 'vitest'
import { lireGel, dateGelRetenue, formaterJourMois, enregistrerGel, lireGelEnregistre } from './gel.js'
import { db } from './db/database.js'
import { exporterDonnees, importerDonnees } from './db/sauvegarde.js'

const j = (jour, mois) => ({ jour: String(jour), mois: String(mois) })
const rien = { jour: '', mois: '' }
const saisie = (o = {}) => ({ mediane: j(15, 4), quintile: rien, premiere: rien, risque: 'mediane', ...o })

describe('lireGel', () => {
  it('lit les dates et le risque retenu', () => {
    expect(lireGel(saisie({ quintile: j(30, 4), premiere: j(1, 11), risque: 'quintile' }))).toEqual({
      ok: true,
      valeur: { derniere: { mediane: '04-15', quintile: '04-30' }, premiere: '11-01', risque: 'quintile' },
    })
  })

  it('accepte une seule date de dernière gelée, celle du risque choisi', () => {
    expect(lireGel(saisie()).valeur).toEqual({ derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' })
  })

  it('refuse si la date du risque choisi manque, sans rien supposer', () => {
    const r = lireGel(saisie({ risque: 'quintile' }))
    expect(r.ok).toBe(false)
    expect(r.message).toMatch(/1 année sur 5/)
  })

  it('refuse un jour sans mois et une date impossible', () => {
    expect(lireGel(saisie({ premiere: { jour: '3', mois: '' } })).ok).toBe(false)
    expect(lireGel(saisie({ mediane: j(31, 4) })).ok).toBe(false)
    expect(lireGel(saisie({ mediane: j(29, 2) })).ok).toBe(false)
    expect(lireGel(saisie({ mediane: j('1.5', 4) })).ok).toBe(false)
  })

  it('refuse une date « 1 sur 5 » plus précoce que la date « 1 sur 2 »', () => {
    const r = lireGel(saisie({ quintile: j(1, 4) }))
    expect(r.ok).toBe(false)
    expect(r.message).toMatch(/plus tard/)
  })
})

describe('dateGelRetenue', () => {
  const gel = { derniere: { mediane: '04-15', quintile: '04-30' }, premiere: null, risque: 'quintile' }
  it('suit le risque choisi', () => {
    expect(dateGelRetenue(gel)).toBe('04-30')
    expect(dateGelRetenue({ ...gel, risque: 'mediane' })).toBe('04-15')
  })
  it('vaut null sans saisie', () => {
    expect(dateGelRetenue(null)).toBeNull()
    expect(dateGelRetenue(undefined)).toBeNull()
  })
})

it('formaterJourMois écrit la date en français', () => {
  expect(formaterJourMois('04-01')).toBe('1er avril')
  expect(formaterJourMois('11-15')).toBe('15 novembre')
  expect(formaterJourMois(null)).toBe('non renseigné')
})

describe('enregistrement et sauvegarde', () => {
  beforeEach(async () => { for (const t of db.tables) await t.clear() })

  it('la date de gel est incluse dans l\'export et revient à l\'import', async () => {
    const valeur = lireGel(saisie()).valeur
    await enregistrerGel(valeur)
    const fichier = await exporterDonnees()
    await db.settings.clear()
    expect(await lireGelEnregistre()).toBeNull()
    await importerDonnees(fichier, 'remplacer')
    expect(await lireGelEnregistre()).toEqual(valeur)
  })
})
