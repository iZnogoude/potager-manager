import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './database.js'
import { definirCuvesDePlanche, cuvesDePlanche, supprimerConnexionsDe } from './connexions.js'

describe('connexions cuve → planche', () => {
  beforeEach(async () => {
    await db.connexions.clear()
  })

  it('enregistre les cuves raccordées à une planche', async () => {
    await definirCuvesDePlanche(20, [10, 11])
    expect((await cuvesDePlanche(20)).sort()).toEqual([10, 11])
  })

  it('remplace la liste précédente à chaque enregistrement', async () => {
    await definirCuvesDePlanche(20, [10, 11])
    await definirCuvesDePlanche(20, [11])
    expect(await cuvesDePlanche(20)).toEqual([11])
  })

  it('ne touche pas aux raccordements des autres planches', async () => {
    await definirCuvesDePlanche(20, [10])
    await definirCuvesDePlanche(21, [10])
    await definirCuvesDePlanche(20, [])
    expect(await cuvesDePlanche(20)).toEqual([])
    expect(await cuvesDePlanche(21)).toEqual([10])
  })

  it('stocke source cuve et cible planche dans la table connexions', async () => {
    await definirCuvesDePlanche(20, [10])
    const [c] = await db.connexions.toArray()
    expect(c).toMatchObject({ sourceId: 10, sourceType: 'cuve', cibleId: 20, cibleType: 'planche' })
  })

  it('supprime les raccordements d\'une planche ou d\'une cuve supprimée', async () => {
    await definirCuvesDePlanche(20, [10, 11])
    await definirCuvesDePlanche(21, [10])
    await supprimerConnexionsDe('cuve', 10)
    expect(await cuvesDePlanche(20)).toEqual([11])
    expect(await cuvesDePlanche(21)).toEqual([])
    await supprimerConnexionsDe('planche', 20)
    expect(await db.connexions.count()).toBe(0)
  })
})
