import { describe, it, expect, beforeEach } from 'vitest'
import Dexie from 'dexie'
import { db, declarerSchema, SCHEMAS } from './database.js'
import { supprimerConnexionsDe } from './connexions.js'
import { importerDonnees } from './sauvegarde.js'

async function vider() { for (const t of db.tables) await t.clear() }

const sauvegarde = (schema, tables) => ({ application: 'potager-manager', format: 1, schema, tables })

describe('matériel d\'arrosage (schéma 10, #20)', () => {
  beforeEach(vider)

  it('migration : les anciens types reconnus sont traduits, les autres gardés tels quels', async () => {
    const nom = 'migration-materiel'
    await Dexie.delete(nom)
    const ancienne = declarerSchema(new Dexie(nom), SCHEMAS, 9)
    await ancienne.table('materielArrosage').bulkAdd([
      { nom: 'A', type: 'Tuyau poreux', actif: true },
      { nom: 'B', type: 'Goutte-à-goutte', actif: true },
      { nom: 'C', type: 'Filtre', actif: false },
      { nom: 'D', type: 'Programmateur', actif: true, specs: 'à pile' },
    ])
    ancienne.close()
    const migree = declarerSchema(new Dexie(nom), SCHEMAS)
    const lignes = await migree.table('materielArrosage').toArray()
    expect(lignes.map(l => l.type)).toEqual(['tuyau-poreux', 'goutte-a-goutte', 'filtre', 'Programmateur'])
    expect(lignes[3].specs).toBe('à pile')
    migree.close()
    await Dexie.delete(nom)
  })

  it('une planche supprimée est retirée du matériel qui l\'arrosait', async () => {
    const id = await db.materielArrosage.add({ nom: 'A', type: 'oya', plancheIds: [1, 2] })
    await supprimerConnexionsDe('planche', 1)
    expect((await db.materielArrosage.get(id)).plancheIds).toEqual([2])
  })

  it('fusion : le lien matériel → planche suit les nouveaux identifiants', async () => {
    await db.planches.add({ nom: 'déjà là' })
    await importerDonnees(sauvegarde(10, {
      planches: [{ id: 1, nom: 'importée' }],
      materielArrosage: [{ id: 1, nom: 'Tuyau', type: 'tuyau-poreux', plancheIds: [1, 99], pressionMinBar: 0.14, source: 'fiche' }],
    }), 'fusionner')
    const importee = await db.planches.where('nom').equals('importée').first()
    const m = (await db.materielArrosage.toArray())[0]
    expect(m.plancheIds).toEqual([importee.id])
    expect(m).toMatchObject({ pressionMinBar: 0.14, source: 'fiche' })
  })
})
