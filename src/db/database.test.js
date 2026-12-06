import { describe, it, expect, beforeEach } from 'vitest'
import { db, getSetting, setSetting } from './database.js'

describe('base IndexedDB simulée', () => {
  beforeEach(async () => {
    await db.settings.clear()
  })

  it('renvoie null pour un réglage absent', async () => {
    expect(await getSetting('inexistant')).toBeNull()
  })

  it('enregistre puis relit un réglage', async () => {
    await setSetting('terrain', { nom: 'Test' })
    expect(await getSetting('terrain')).toEqual({ nom: 'Test' })
  })

  it('met à jour un réglage existant sans le dupliquer', async () => {
    await setSetting('seeded', false)
    await setSetting('seeded', true)
    expect(await getSetting('seeded')).toBe(true)
    expect(await db.settings.where('key').equals('seeded').count()).toBe(1)
  })
})
