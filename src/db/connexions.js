import { db } from './database.js'

/** Remplace la liste des cuves qui arrosent une planche (table `connexions`). */
export async function definirCuvesDePlanche(plancheId, cuveIds) {
  await db.transaction('rw', db.connexions, async () => {
    await db.connexions
      .where('cibleId').equals(plancheId)
      .filter(c => c.cibleType === 'planche')
      .delete()
    for (const cuveId of cuveIds) {
      await db.connexions.add({ sourceId: cuveId, sourceType: 'cuve', cibleId: plancheId, cibleType: 'planche' })
    }
  })
}

/** Identifiants des cuves qui arrosent une planche. */
export async function cuvesDePlanche(plancheId) {
  const lignes = await db.connexions
    .where('cibleId').equals(plancheId)
    .filter(c => c.cibleType === 'planche' && c.sourceType === 'cuve')
    .toArray()
  return lignes.map(c => c.sourceId)
}

/** Supprime les raccordements d'un objet (planche ou cuve) qui disparaît, et retire une
 * planche disparue du matériel qui l'arrosait. */
export async function supprimerConnexionsDe(type, id) {
  await db.transaction('rw', db.connexions, db.materielArrosage, async () => {
    if (type === 'planche') {
      await db.materielArrosage.where('plancheIds').equals(id)
        .modify(m => { m.plancheIds = m.plancheIds.filter(p => p !== id) })
    }
    await db.connexions.where('sourceId').equals(id).filter(c => c.sourceType === type).delete()
    await db.connexions.where('cibleId').equals(id).filter(c => c.cibleType === type).delete()
  })
}
