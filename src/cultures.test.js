import { describe, it, expect, beforeEach } from 'vitest'
import { lireCulture, planchesVoisines, lireDistanceVoisinage, enregistrerDistanceVoisinage, DISTANCE_VOISINAGE_DEFAUT_CM } from './cultures.js'
import { db } from './db/database.js'
import { exporterDonnees, importerDonnees } from './db/sauvegarde.js'

const saisie = (o = {}) => ({ planteId: '3', saison: '2027', dateSemis: '', datePlantation: '', quantite: '', surfaceM2: '', ...o })

describe('lireCulture', () => {
  it('lit la plante, la saison, les dates, la quantité et la surface', () => {
    expect(lireCulture(saisie({ dateSemis: '2027-03-01', datePlantation: '2027-05-15', quantite: '6', surfaceM2: '1,5' }))).toEqual({
      ok: true,
      valeur: { planteId: 3, saison: 2027, dateSemis: '2027-03-01', datePlantation: '2027-05-15', quantite: 6, surfaceM2: 1.5 },
    })
  })
  it('dates, quantité et surface sont facultatives', () => {
    expect(lireCulture(saisie()).valeur).toMatchObject({ dateSemis: null, datePlantation: null, quantite: null, surfaceM2: null })
  })
  it('refuse sans plante, saison absurde, quantité non entière, plantation avant le semis', () => {
    expect(lireCulture(saisie({ planteId: '' })).ok).toBe(false)
    expect(lireCulture(saisie({ saison: '12' })).ok).toBe(false)
    expect(lireCulture(saisie({ quantite: '1.5' })).ok).toBe(false)
    expect(lireCulture(saisie({ dateSemis: '2027-05-01', datePlantation: '2027-04-01' })).ok).toBe(false)
  })
})

describe('planchesVoisines', () => {
  const p = (id, x, y) => ({ id, x, y, largeurCm: 100, longueurCm: 200 })
  const a = p(1, 0, 0)
  it('retient les planches dont les bords sont à la distance réglée au plus', () => {
    const planches = [a, p(2, 200, 0), p(3, 201, 0), p(4, 0, 250), p(5, 180, 280)]
    // 2 : écart 100 ; 3 : 101 ; 4 : 50 en hauteur ; 5 : en diagonale (80 ; 80) = 113
    expect(planchesVoisines(a, planches, 100).map(v => v.id)).toEqual([2, 4])
    expect(planchesVoisines(a, planches, 120).map(v => v.id)).toEqual([2, 3, 4, 5])
  })
  it('ignore la planche elle-même et les planches sans position', () => {
    expect(planchesVoisines(a, [a, { id: 9 }], 1000)).toEqual([])
  })
})

describe('distance de voisinage', () => {
  beforeEach(() => db.settings.clear())
  it('vaut 1 m tant que le jardinier ne l\'a pas réglée, puis suit son réglage', async () => {
    expect(DISTANCE_VOISINAGE_DEFAUT_CM).toBe(100)
    expect(await lireDistanceVoisinage()).toBe(100)
    await enregistrerDistanceVoisinage(0)
    expect(await lireDistanceVoisinage()).toBe(0)
  })
})

describe('cultures et sauvegarde', () => {
  beforeEach(async () => { for (const t of db.tables) await t.clear() })

  async function jardin() {
    const plancheId = await db.planches.add({ nom: 'P1' })
    const planteId = await db.plantes.add({ nom: 'Tomate', cle: 'tomate' })
    await db.cultures.add({ plancheId, planteId, saison: 2027 })
  }

  it('la fusion rattache la culture à la planche copiée et à la plante existante', async () => {
    await jardin()
    const fichier = await exporterDonnees()
    await importerDonnees(fichier, 'fusionner')
    const planches = await db.planches.toArray()
    const cultures = await db.cultures.toArray()
    expect(cultures).toHaveLength(2)
    expect(cultures[1].plancheId).toBe(planches[1].id)
    expect(cultures[1].planteId).toBe(cultures[0].planteId)
  })

  it('une culture sans planche dans le fichier est écartée', async () => {
    await jardin()
    const fichier = await exporterDonnees()
    fichier.tables.planches = []
    await db.cultures.clear()
    const bilan = await importerDonnees(fichier, 'fusionner')
    expect(await db.cultures.count()).toBe(0)
    expect(bilan.ignores.cultures).toBe(1)
  })

  it('un fichier d\'avant les cultures s\'importe', async () => {
    const fichier = { application: 'potager-manager', format: 1, schema: 3, tables: { planches: [{ id: 1, nom: 'Ancienne' }] } }
    await importerDonnees(fichier, 'remplacer')
    expect((await db.planches.toArray())[0].nom).toBe('Ancienne')
    expect(await db.cultures.count()).toBe(0)
  })
})
