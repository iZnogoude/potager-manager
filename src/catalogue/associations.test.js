import { describe, it, expect } from 'vitest'
import Dexie from 'dexie'
import ASSOCIATIONS from '../data/associations.json'
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'
import { SCHEMAS, declarerSchema } from '../db/database.js'
import { synchroniserCatalogue } from './catalogue.js'
import {
  MECANISMES, RELATIONS, validerAssociation, chargerAssociations, synchroniserAssociations,
  formulation, trierAssociations, ANCIENNES_ASSOCIATIONS, migrerAssociationsV3,
} from './associations.js'

const IDS = new Set(SOURCES.sources.map(s => s.id))
const CLES = new Set(PLANTES.plantes.map(p => p.cle))
let n = 0
const nouvelleBase = (schemas = SCHEMAS) => declarerSchema(new Dexie(`test-associations-${++n}`), schemas)

const entree = (extra = {}) => ({
  cle: 'essai', plantes1: ['basilic'], plantes2: ['tomate'], relation: 'favorable',
  mecanisme: 'auxiliaires', niveau: 'tradition', affirmation: 'Le basilic protège la tomate.',
  source: 'rim-2020', ...extra,
})
const raisons = e => validerAssociation(e, IDS, CLES).join(' ')

/** Associations livrées qui relient deux plantes, dans un sens ou dans l'autre. */
function entre(a, b) {
  return ASSOCIATIONS.associations.filter(x =>
    (x.plantes1.includes(a) && x.plantes2.includes(b)) || (x.plantes1.includes(b) && x.plantes2.includes(a)))
}

describe('jeu de départ (src/data/associations.json)', () => {
  it('est entièrement valide', () => {
    const { associations, refusees } = chargerAssociations()
    expect(refusees).toEqual([])
    expect(associations).toHaveLength(ASSOCIATIONS.associations.length)
    expect(associations.length).toBeGreaterThan(90)
  })

  it('a des identifiants uniques et ne cite que des plantes du catalogue et des sources connues', () => {
    const cles = ASSOCIATIONS.associations.map(a => a.cle)
    expect(new Set(cles).size).toBe(cles.length)
    for (const a of ASSOCIATIONS.associations) {
      for (const p of [...a.plantes1, ...a.plantes2]) expect(CLES.has(p), `${a.cle} : ${p}`).toBe(true)
      expect(IDS.has(a.source), a.cle).toBe(true)
    }
  })

  it('reprend les études avec leur niveau réel', () => {
    const [oeillet] = entre('oeillet-d-inde', 'pomme-de-terre')
    expect([oeillet.relation, oeillet.mecanisme, oeillet.niveau, oeillet.source])
      .toEqual(['culture-prealable', 'nematodes', 'prouve', 'hooks-2010'])
    expect(oeillet.mythe).toMatch(/tous les nématodes/)
    const [basilic] = entre('basilic', 'tomate')
    expect(basilic.niveau).toBe('tradition') // les prédateurs attirés sont prouvés, la protection non
    const trefle = entre('trefle', 'chou')[0]
    expect([trefle.niveau, trefle.mecanisme]).toEqual(['prouve', 'couvre-sol'])
    expect(trefle.mythe).toMatch(/odeur/)
  })

  it('reprend la matrice de Franck comme tradition, avec les corrections relues', () => {
    const franck = (a, b) => entre(a, b).filter(x => x.source === 'franck-vdl')
    expect(franck('chou', 'tomate').map(x => x.relation)).toEqual(['favorable'])
    expect(franck('chou', 'oignon').map(x => x.relation)).toEqual(['defavorable'])
    expect(franck('chou', 'poireau').map(x => x.relation)).toEqual(['defavorable'])
    expect(franck('chou', 'fraisier').map(x => x.relation)).toEqual(['defavorable'])
    expect(franck('haricot-vert', 'pois').map(x => x.relation)).toEqual(['defavorable'])
    expect(franck('pomme-de-terre', 'tomate').map(x => x.relation)).toEqual(['defavorable'])
    expect(franck('carotte', 'oignon').map(x => x.relation)).toEqual(['favorable'])
    // « Sortes de chou » ne comprend pas le chou-rave, qui a sa propre colonne
    expect(franck('chou-rave', 'chou').length).toBeLessThanOrEqual(1)
    for (const a of ASSOCIATIONS.associations.filter(x => x.source === 'franck-vdl')) {
      expect(a.niveau, a.cle).toBe('tradition')
    }
  })

  it('ne garde aucune affirmation sans source (bourrache contre la piéride, retirée)', () => {
    expect(ASSOCIATIONS.associations.filter(a => [...a.plantes1, ...a.plantes2].includes('bourrache'))).toEqual([])
  })
})

describe('validation d\'une association', () => {
  it('accepte une association complète', () => {
    expect(validerAssociation(entree(), IDS, CLES)).toEqual([])
    expect(validerAssociation(entree({ mecanisme: undefined }), IDS, CLES)).toEqual([])
  })

  it('refuse une association sans source ou de source inconnue', () => {
    expect(raisons(entree({ source: undefined }))).toMatch(/source manquante/)
    expect(raisons(entree({ source: 'blog' }))).toMatch(/source inconnue « blog »/)
  })

  it('refuse une plante absente du catalogue ou un groupe vide', () => {
    expect(raisons(entree({ plantes2: ['fenouil'] }))).toMatch(/plante inconnue « fenouil »/)
    expect(raisons(entree({ plantes1: [] }))).toMatch(/plantes1/)
  })

  it('refuse un niveau, une relation ou un mécanisme inconnus, et une affirmation vide', () => {
    expect(raisons(entree({ niveau: 'certain' }))).toMatch(/niveau/)
    expect(raisons(entree({ relation: 'neutre' }))).toMatch(/relation/)
    expect(raisons(entree({ mecanisme: 'magie' }))).toMatch(/mécanisme/)
    expect(raisons(entree({ affirmation: ' ' }))).toMatch(/affirmation/)
    expect(raisons(entree({ cle: '' }))).toMatch(/identifiant/)
  })

  it('écarte au chargement les associations refusées et les doublons', () => {
    const donnees = { version: 1, associations: [entree(), entree(), entree({ cle: 'x', source: 'blog' })] }
    const { associations, refusees } = chargerAssociations(donnees, SOURCES, PLANTES)
    expect(associations.map(a => a.cle)).toEqual(['essai'])
    expect(refusees.map(r => r.cle)).toEqual(['essai', 'x'])
  })

  it('connaît les mécanismes du CDC et les relations', () => {
    expect(Object.keys(MECANISMES)).toEqual(
      ['piege', 'auxiliaires', 'couvre-sol', 'support', 'azote', 'allelopathie', 'odeur', 'nematodes'])
    expect(Object.keys(RELATIONS)).toEqual(['favorable', 'defavorable', 'culture-prealable'])
  })
})

describe('formulation', () => {
  it('ne présente jamais une tradition comme un fait', () => {
    expect(formulation({ niveau: 'tradition', affirmation: 'La sauge éloigne la piéride.' }))
      .toBe('Selon la tradition (non démontré) : la sauge éloigne la piéride.')
    expect(formulation({ niveau: 'mythe', affirmation: 'Le trèfle masque l\'odeur.' }))
      .toBe('Mythe : le trèfle masque l\'odeur.')
  })

  it('énonce directement ce qui est prouvé ou reconnu', () => {
    expect(formulation({ niveau: 'prouve', affirmation: 'Le bleuet attire un parasitoïde.' }))
      .toBe('Le bleuet attire un parasitoïde.')
    expect(formulation({ niveau: 'reconnu', affirmation: 'Trois sœurs.' })).toBe('Trois sœurs.')
  })

  it('donne une association ancienne sans source comme non sourcée', () => {
    expect(formulation({ type: 'bonne', raison: 'Se complètent.', origine: 'jardinier' }))
      .toBe('Non sourcé : se complètent.')
  })

  it('range les études avant les traditions', () => {
    const tri = trierAssociations([
      { niveau: 'tradition', affirmation: 'a' }, { niveau: 'mythe', affirmation: 'b' },
      { niveau: 'prouve', affirmation: 'c' }, { origine: 'jardinier', raison: 'd' }, { niveau: 'reconnu', affirmation: 'e' },
    ])
    expect(tri.map(a => a.affirmation ?? a.raison)).toEqual(['c', 'e', 'a', 'b', 'd'])
  })
})

describe('synchronisation avec la base', () => {
  const plantesTest = [{ cle: 'basilic', nom: 'Basilic' }, { cle: 'tomate', nom: 'Tomate' }]

  it('ajoute les associations en traduisant les plantes en identifiants', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, plantesTest)
    const ids = Object.fromEntries((await base.plantes.toArray()).map(p => [p.cle, p.id]))
    expect(await synchroniserAssociations(base, [entree()])).toEqual({ ajoutees: 1, misesAJour: 0 })
    const [ligne] = await base.associations.toArray()
    expect(ligne).toMatchObject({
      cle: 'essai', origine: 'catalogue', plantes1Ids: [ids.basilic], plantes2Ids: [ids.tomate],
      relation: 'favorable', niveau: 'tradition', source: 'rim-2020',
    })
    expect(ligne.plantes1).toBeUndefined()
    expect(await base.associations.where('planteIds').equals(ids.tomate).count()).toBe(1)
    expect(await synchroniserAssociations(base, [entree()])).toEqual({ ajoutees: 0, misesAJour: 0 })
  })

  it('met à jour une association dont la donnée livrée a changé', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, plantesTest)
    await synchroniserAssociations(base, [entree()])
    const corrige = entree({ niveau: 'prouve', affirmation: 'Corrigée.' })
    expect(await synchroniserAssociations(base, [corrige])).toEqual({ ajoutees: 0, misesAJour: 1 })
    expect((await base.associations.toArray()).map(a => [a.niveau, a.affirmation])).toEqual([['prouve', 'Corrigée.']])
  })

  it('omet une plante supprimée et n\'ajoute pas une association dont un côté est vide', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, plantesTest)
    await base.plantes.where('cle').equals('tomate').delete()
    expect(await synchroniserAssociations(base, [entree()])).toEqual({ ajoutees: 0, misesAJour: 0 })
    expect(await base.associations.count()).toBe(0)
  })

  it('ne touche pas aux associations du jardinier', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, plantesTest)
    const perso = await base.associations.add({ origine: 'jardinier', type: 'bonne', raison: 'à moi', planteIds: [] })
    await synchroniserAssociations(base, [entree()])
    expect((await base.associations.get(perso)).raison).toBe('à moi')
  })
})

describe('migration des anciennes associations (schéma 3)', () => {
  it('supprime les 6 associations de départ restées intactes', () => {
    expect(ANCIENNES_ASSOCIATIONS).toHaveLength(6)
    for (const a of ANCIENNES_ASSOCIATIONS) expect(migrerAssociationsV3({ id: 1, ...a }, new Map())).toBeNull()
  })

  it('garde une association modifiée ou ajoutée, comme association du jardinier, avec les identifiants des plantes', () => {
    const plantes = new Map([['Tomate', 4], ['Basilic', 9]])
    const modifiee = { id: 2, ...ANCIENNES_ASSOCIATIONS[0], raison: 'Ma raison' }
    expect(migrerAssociationsV3(modifiee, plantes)).toEqual({
      ...modifiee, origine: 'jardinier', plantes1Ids: [4], plantes2Ids: [9], planteIds: [4, 9],
    })
    const inconnue = { id: 3, plante1: 'Fève', plante2: 'Ail', type: 'mauvaise', raison: '' }
    expect(migrerAssociationsV3(inconnue, plantes)).toEqual({
      ...inconnue, origine: 'jardinier', plantes1Ids: [], plantes2Ids: [], planteIds: [],
    })
  })

  it('s\'applique en ouvrant une base de la version 2', async () => {
    const nom = `test-associations-migration-${++n}`
    const v2 = declarerSchema(new Dexie(nom), SCHEMAS, 2)
    await v2.plantes.bulkAdd([{ nom: 'Tomate', cle: 'tomate', origine: 'catalogue' }, { nom: 'Basilic', cle: 'basilic', origine: 'catalogue' }])
    await v2.associations.bulkAdd([
      ...ANCIENNES_ASSOCIATIONS,
      { plante1: 'Tomate', plante2: 'Basilic', type: 'bonne', raison: 'Testé chez moi' },
    ])
    v2.close()
    const v3 = declarerSchema(new Dexie(nom), SCHEMAS)
    await v3.open()
    const restantes = await v3.associations.toArray()
    expect(restantes).toHaveLength(1)
    expect(restantes[0]).toMatchObject({ raison: 'Testé chez moi', origine: 'jardinier', planteIds: [1, 2] })
    expect(await v3.associations.where('planteIds').equals(1).count()).toBe(1)
    v3.close()
  })
})
