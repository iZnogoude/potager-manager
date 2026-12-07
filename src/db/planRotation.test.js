import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './database.js'
import { importerDonnees, exporterDonnees } from './sauvegarde.js'
import { lirePlans, placerGroupe, reglerPlan, choisirInterculture, supprimerPlanDe } from '../rotation.js'

async function vider() { for (const t of db.tables) await t.clear() }
const sauvegarde = (schema, tables) => ({ application: 'potager-manager', format: 1, schema, tables })

describe('plan de rotation (schéma 12, #17)', () => {
  beforeEach(vider)

  it('place un groupe par planche pour l\'année 1, une seule ligne par planche', async () => {
    await placerGroupe({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'choux' })
    await placerGroupe({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'pommes-de-terre' })
    const plans = await lirePlans()
    expect(plans).toHaveLength(1)
    expect(plans[0]).toMatchObject({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'pommes-de-terre' })
  })

  it('régler l\'année 1 s\'applique à toutes les planches ; changer de cycle efface les groupes et intercultures', async () => {
    await placerGroupe({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'choux' })
    await placerGroupe({ plancheId: 2, anneeDebut: 2027, cycle: 3, groupeDepart: 'pommes-de-terre' })
    await choisirInterculture(1, 2027, 'phacelie')
    await reglerPlan({ anneeDebut: 2028, cycle: 3 })
    let plans = await lirePlans()
    expect(plans.map(p => [p.anneeDebut, p.groupeDepart])).toEqual([[2028, 'choux'], [2028, 'pommes-de-terre']])
    await reglerPlan({ anneeDebut: 2028, cycle: 4 })
    plans = await lirePlans()
    expect(plans.map(p => [p.cycle, p.groupeDepart, p.intercultures])).toEqual([[4, null, {}], [4, null, {}]])
  })

  it('note et retire l\'engrais vert choisi pour une interculture', async () => {
    await placerGroupe({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'choux' })
    await choisirInterculture(1, 2027, 'phacelie')
    expect((await lirePlans())[0].intercultures).toEqual({ 2027: 'phacelie' })
    await choisirInterculture(1, 2027, null)
    expect((await lirePlans())[0].intercultures).toEqual({})
  })

  it('une planche supprimée sort du plan', async () => {
    await placerGroupe({ plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'choux' })
    await supprimerPlanDe(1)
    expect(await lirePlans()).toEqual([])
  })

  it('export et fusion : le plan suit les nouveaux identifiants des planches', async () => {
    await db.planches.add({ nom: 'déjà là' })
    await importerDonnees(sauvegarde(12, {
      planches: [{ id: 1, nom: 'importée' }],
      planRotation: [{ id: 1, plancheId: 1, anneeDebut: 2027, cycle: 3, groupeDepart: 'choux', intercultures: { 2027: 'phacelie' } }],
    }), 'fusionner')
    const importee = await db.planches.where('nom').equals('importée').first()
    const [p] = await lirePlans()
    expect(p).toMatchObject({ plancheId: importee.id, groupeDepart: 'choux', intercultures: { 2027: 'phacelie' } })
    expect((await exporterDonnees()).tables.planRotation).toHaveLength(1)
  })
})
