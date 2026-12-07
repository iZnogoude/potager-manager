import { describe, it, expect } from 'vitest'
import Dexie from 'dexie'
import { SCHEMAS, declarerSchema } from './database.js'
import { exporterDonnees, importerDonnees, lireFichierSauvegarde, ErreurSauvegarde, REGLES_FUSION, tablesDuSchema, nomFichierSauvegarde, resumeSauvegarde } from './sauvegarde.js'

let n = 0
/** Base neuve et isolée, déclarée avec les schémas donnés. */
const ACTUELLE = SCHEMAS.at(-1).version
const SUIVANTE = ACTUELLE + 1
function nouvelleBase(schemas = SCHEMAS) {
  return declarerSchema(new Dexie(`test-sauvegarde-${++n}`), schemas)
}

async function remplirJardin(base) {
  await base.settings.bulkAdd([
    { key: 'terrain', value: { nom: 'Jardin test', longueur: 30, largeur: 20 } },
    { key: 'seeded', value: true },
  ])
  const n1 = await base.niveaux.add({ nom: 'Haut', altitudeCm: 200, x: 0, y: 0, w: 500, h: 300 })
  const n2 = await base.niveaux.add({ nom: 'Bas', altitudeCm: 0, x: 0, y: 300, w: 500, h: 300 })
  const p = await base.planches.add({ nom: 'P1', niveauId: n2, largeurCm: 120, longueurCm: 300 })
  const c = await base.cuves.add({ nom: 'IBC #1', niveauId: n1, capaciteL: 1000, hauteurCuveCm: 116 })
  await base.connexions.add({ sourceId: c, sourceType: 'cuve', cibleId: p, cibleType: 'planche' })
  await base.plantes.add({ nom: 'Tomate', famille: 'Solanacée' })
  await base.races.add({ nom: 'Gasconne', ponteJour: 0.55 })
  await base.poulailler.add({ x: 10, y: 10, occupants: [] })
}

async function contenu(base) {
  const r = {}
  for (const t of base.tables) r[t.name] = await t.toArray()
  return r
}

describe('export', () => {
  it('produit un fichier unique avec les numéros de format et de schéma et toutes les tables', async () => {
    const base = nouvelleBase()
    await remplirJardin(base)
    const fichier = await exporterDonnees(base)
    expect(fichier.application).toBe('potager-manager')
    expect(fichier.format).toBe(1)
    expect(fichier.schema).toBe(ACTUELLE)
    expect(typeof fichier.exporteLe).toBe('string')
    expect(Object.keys(fichier.tables).sort()).toEqual([...tablesDuSchema(ACTUELLE)].sort())
    expect(fichier.tables.planches).toEqual([{ id: 1, nom: 'P1', niveauId: 2, largeurCm: 120, longueurCm: 300 }])
  })

  it('reste un JSON valide après sérialisation', async () => {
    const base = nouvelleBase()
    await remplirJardin(base)
    const texte = JSON.stringify(await exporterDonnees(base))
    expect(JSON.parse(texte).tables.cuves[0].nom).toBe('IBC #1')
  })
})

describe('import en mode remplacer', () => {
  it('fait un aller-retour sans perte vers une base qui avait d\'autres données', async () => {
    const source = nouvelleBase()
    await remplirJardin(source)
    const fichier = JSON.parse(JSON.stringify(await exporterDonnees(source)))

    const cible = nouvelleBase()
    await cible.planches.add({ nom: 'À effacer' })
    await cible.settings.add({ key: 'terrain', value: { nom: 'Autre' } })
    await importerDonnees(fichier, 'remplacer', cible)

    expect(await contenu(cible)).toEqual(await contenu(source))
  })
})

describe('fichier refusé avec une erreur claire', () => {
  const valide = () => ({ application: 'potager-manager', format: 1, schema: 1, exporteLe: '2026-12-06T00:00:00.000Z', tables: { planches: [{ id: 1, nom: 'P1' }] } })

  async function refus(fichier, message) {
    const base = nouvelleBase()
    await base.planches.add({ nom: 'Intacte' })
    const essai = importerDonnees(fichier, 'remplacer', base)
    await expect(essai).rejects.toThrow(ErreurSauvegarde)
    await expect(essai).rejects.toThrow(message)
    expect((await base.planches.toArray()).map(p => p.nom)).toEqual(['Intacte'])
  }

  it('texte qui n\'est pas du JSON', () => {
    expect(() => lireFichierSauvegarde('{pas du json')).toThrow(ErreurSauvegarde)
    expect(() => lireFichierSauvegarde('{pas du json')).toThrow('pas un fichier JSON')
    expect(lireFichierSauvegarde(JSON.stringify(valide())).schema).toBe(1)
  })

  it('fichier qui ne vient pas de Potager Manager', async () => {
    await refus({ ...valide(), application: 'autre' }, 'pas une sauvegarde de Potager Manager')
    await refus([1, 2], 'pas une sauvegarde de Potager Manager')
    await refus(null, 'pas une sauvegarde de Potager Manager')
  })

  it('version de format ou de schéma plus récente que l\'application', async () => {
    await refus({ ...valide(), format: 2 }, 'version plus récente')
    await refus({ ...valide(), schema: 99 }, 'version plus récente')
  })

  it('numéro de version absent ou invalide', async () => {
    await refus({ ...valide(), format: undefined }, 'numéro de format invalide')
    await refus({ ...valide(), schema: 0 }, 'numéro de schéma invalide')
    await refus({ ...valide(), schema: '1' }, 'numéro de schéma invalide')
  })

  it('tables mal formées', async () => {
    await refus({ ...valide(), tables: [] }, 'liste des tables absente')
    await refus({ ...valide(), tables: { inconnue: [] } }, 'table inconnue « inconnue »')
    await refus({ ...valide(), tables: { planches: {} } }, 'table « planches » mal formée')
    await refus({ ...valide(), tables: { planches: ['x'] } }, 'table « planches » : ligne 1 mal formée')
    await refus({ ...valide(), tables: { planches: [{ nom: 'sans id' }] } }, 'table « planches » : ligne 1 sans identifiant valide')
    await refus({ ...valide(), tables: { planches: [{ id: 1 }, { id: 1 }] } }, 'table « planches » : identifiant 1 en double')
  })

  it('mode d\'import inconnu', async () => {
    const base = nouvelleBase()
    await expect(importerDonnees(valide(), 'ecraser', base)).rejects.toThrow('Mode d\'import inconnu')
  })
})

// Version suivante fictive, déclarée seulement ici : les planches gagnent un type, une
// table apparaît. Elle simule le prochain ticket [S].
const SCHEMAS_V2 = [
  ...SCHEMAS,
  {
    version: SUIVANTE,
    stores: { planches: '++id, niveauId, nom, type', recoltes: '++id, plancheId, date' },
    upgrade: tx => tx.table('planches').toCollection().modify(p => { p.type = 'pleine-terre' }),
  },
]

describe('évolution du schéma', () => {
  it('migre la base de la version actuelle vers la suivante sans perdre de données', async () => {
    const nom = `test-migration-${++n}`
    const v1 = declarerSchema(new Dexie(nom), SCHEMAS)
    await remplirJardin(v1)
    const avant = await contenu(v1)
    v1.close()

    const v2 = declarerSchema(new Dexie(nom), SCHEMAS_V2)
    await v2.open()
    expect(v2.verno).toBe(SUIVANTE)
    const apres = await contenu(v2)
    expect(apres.planches).toEqual(avant.planches.map(p => ({ ...p, type: 'pleine-terre' })))
    expect(apres.connexions).toEqual(avant.connexions)
    expect(apres.settings).toEqual(avant.settings)
    expect(apres.recoltes).toEqual([])
  })

  it('importe un fichier de la version précédente en lui appliquant les migrations', async () => {
    const ancienne = nouvelleBase(SCHEMAS)
    await remplirJardin(ancienne)
    const fichier = JSON.parse(JSON.stringify(await exporterDonnees(ancienne)))
    expect(fichier.schema).toBe(ACTUELLE)

    const actuelle = nouvelleBase(SCHEMAS_V2)
    await importerDonnees(fichier, 'remplacer', actuelle, SCHEMAS_V2)

    const resultat = await contenu(actuelle)
    expect(resultat.planches).toEqual(fichier.tables.planches.map(p => ({ ...p, type: 'pleine-terre' })))
    expect(resultat.cuves).toEqual(fichier.tables.cuves)
    expect(resultat.recoltes).toEqual([])
    expect((await exporterDonnees(actuelle)).schema).toBe(SUIVANTE)
  })

  it('refuse dans un fichier ancien une table qui n\'existait pas encore', async () => {
    const fichier = { application: 'potager-manager', format: 1, schema: ACTUELLE, tables: { recoltes: [] } }
    await expect(importerDonnees(fichier, 'remplacer', nouvelleBase(SCHEMAS_V2), SCHEMAS_V2))
      .rejects.toThrow('table inconnue « recoltes »')
  })

  it('importe une sauvegarde du schéma 1 en migrant ses anciennes plantes vers le catalogue', async () => {
    const fichier = {
      application: 'potager-manager', format: 1, schema: 1, exporteLe: '2026-12-06T00:00:00.000Z',
      tables: { plantes: [
        { id: 4, nom: 'Tomate', famille: 'Solanacée', semisDebut: 2 },
        { id: 8, nom: 'Pomme de terre Sarpo Mira', famille: 'Solanacée', semisDebut: null, notes: 'Résistant mildiou' },
      ] },
    }
    const base = nouvelleBase()
    await importerDonnees(fichier, 'remplacer', base)
    const [tomate, sarpo] = await base.plantes.toArray()
    expect([tomate.id, tomate.cle, tomate.origine, tomate.famille.valeur]).toEqual([4, 'tomate', 'catalogue', 'Solanacées'])
    expect([sarpo.id, sarpo.origine, sarpo.notes]).toEqual([8, 'jardinier', 'Résistant mildiou'])
  })
})

describe('import en mode fusionner', () => {
  async function fichierDu(remplir) {
    const source = nouvelleBase()
    await remplir(source)
    return JSON.parse(JSON.stringify(await exporterDonnees(source)))
  }

  it('ajoute les objets du jardin avec de nouveaux identifiants et des liens qui suivent', async () => {
    const fichier = await fichierDu(remplirJardin)
    const cible = nouvelleBase()
    const nLocal = await cible.niveaux.add({ nom: 'Local', altitudeCm: 50 })
    const pLocal = await cible.planches.add({ nom: 'Locale', niveauId: nLocal })

    await importerDonnees(fichier, 'fusionner', cible)

    const niveaux = await cible.niveaux.toArray()
    expect(niveaux.map(x => x.nom)).toEqual(['Local', 'Haut', 'Bas'])
    const bas = niveaux.find(x => x.nom === 'Bas')
    const haut = niveaux.find(x => x.nom === 'Haut')
    const planches = await cible.planches.toArray()
    expect(planches).toHaveLength(2)
    expect(planches.find(x => x.id === pLocal)).toEqual({ id: pLocal, nom: 'Locale', niveauId: nLocal })
    const p1 = planches.find(x => x.nom === 'P1')
    expect(p1.niveauId).toBe(bas.id)
    const [cuve] = await cible.cuves.toArray()
    expect(cuve.niveauId).toBe(haut.id)
    expect(await cible.connexions.toArray()).toEqual([
      { id: 1, sourceId: cuve.id, sourceType: 'cuve', cibleId: p1.id, cibleType: 'planche' },
    ])
  })

  it('n\'ajoute pas une plante, une race ou une association dont le nom existe déjà', async () => {
    const fichier = await fichierDu(async b => {
      await b.plantes.bulkAdd([{ nom: 'Tomate', famille: 'Solanacée' }, { nom: 'Fève', famille: 'Fabacée' }])
      await b.races.add({ nom: 'Gasconne', ponteJour: 0.55 })
      await b.associations.bulkAdd([
        { plante1: 'Basilic', plante2: 'Tomate', type: 'bonne' },
        { plante1: 'Fève', plante2: 'Ail', type: 'mauvaise' },
      ])
    })
    const cible = nouvelleBase()
    await cible.plantes.add({ nom: 'Tomate', famille: 'Solanacée', notes: 'locale' })
    await cible.races.add({ nom: 'Gasconne', ponteJour: 0.6 })
    await cible.associations.add({ plante1: 'Tomate', plante2: 'Basilic', type: 'bonne' })

    const bilan = await importerDonnees(fichier, 'fusionner', cible)

    expect((await cible.plantes.toArray()).map(x => [x.nom, x.notes])).toEqual([['Tomate', 'locale'], ['Fève', undefined]])
    expect((await cible.races.toArray()).map(x => x.ponteJour)).toEqual([0.6])
    expect((await cible.associations.toArray()).map(x => x.plante1)).toEqual(['Tomate', 'Fève'])
    expect(bilan.ajoutes.plantes).toBe(1)
    expect(bilan.ignores.plantes).toBe(1)
  })

  it('garde les réglages et le poulailler locaux, ajoute seulement ce qui manque', async () => {
    const fichier = await fichierDu(async b => {
      await b.settings.bulkAdd([{ key: 'terrain', value: { nom: 'Fichier' } }, { key: 'nouveau', value: 3 }])
      await b.poulailler.add({ x: 1, occupants: ['fichier'] })
    })
    const cible = nouvelleBase()
    await cible.settings.add({ key: 'terrain', value: { nom: 'Local' } })
    await cible.poulailler.add({ x: 9, occupants: ['local'] })

    await importerDonnees(fichier, 'fusionner', cible)

    expect((await cible.settings.toArray()).map(x => [x.key, x.value])).toEqual([['terrain', { nom: 'Local' }], ['nouveau', 3]])
    expect((await cible.poulailler.toArray()).map(x => x.occupants)).toEqual([['local']])

    const vide = nouvelleBase()
    await importerDonnees(fichier, 'fusionner', vide)
    expect((await vide.poulailler.toArray()).map(x => x.occupants)).toEqual([['fichier']])
  })

  it('écarte un raccordement qui pointe vers un objet absent du fichier', async () => {
    const fichier = await fichierDu(async b => {
      const c = await b.cuves.add({ nom: 'C', niveauId: 42 })
      await b.connexions.bulkAdd([
        { sourceId: c, sourceType: 'cuve', cibleId: 77, cibleType: 'planche' },
        { sourceId: c, sourceType: 'inconnu', cibleId: c, cibleType: 'cuve' },
      ])
    })
    const cible = nouvelleBase()
    await importerDonnees(fichier, 'fusionner', cible)
    expect(await cible.connexions.count()).toBe(0)
    expect((await cible.cuves.toArray())[0].niveauId).toBeNull()
  })

  it('fusionne aussi un fichier de la version précédente', async () => {
    const fichier = await fichierDu(remplirJardin)
    const cible = nouvelleBase(SCHEMAS_V2)
    await cible.planches.add({ nom: 'Locale', type: 'butte' })
    await importerDonnees(fichier, 'fusionner', cible, SCHEMAS_V2)
    expect((await cible.planches.toArray()).map(x => [x.nom, x.type])).toEqual([['Locale', 'butte'], ['P1', 'pleine-terre']])
  })

  it('reconnaît une plante du catalogue à sa clé, même renommée', async () => {
    const fichier = await fichierDu(async b => {
      await b.plantes.bulkAdd([
        { cle: 'tomate', nom: 'Tomate', origine: 'catalogue' },
        { cle: 'poireau', nom: 'Poireau', origine: 'catalogue' },
      ])
    })
    const cible = nouvelleBase()
    await cible.plantes.add({ cle: 'tomate', nom: 'Tomate cerise', origine: 'catalogue', modifie: true })
    const bilan = await importerDonnees(fichier, 'fusionner', cible)
    expect((await cible.plantes.toArray()).map(x => x.nom)).toEqual(['Tomate cerise', 'Poireau'])
    expect([bilan.ajoutes.plantes, bilan.ignores.plantes]).toEqual([1, 1])
  })

  it('traduit les plantes d\'une association et la reconnaît à sa clé', async () => {
    const fichier = await fichierDu(async b => {
      const [basilic, tomate, feve] = await b.plantes.bulkAdd([
        { cle: 'basilic', nom: 'Basilic', origine: 'catalogue' },
        { cle: 'tomate', nom: 'Tomate', origine: 'catalogue' },
        { nom: 'Fève', origine: 'jardinier' },
      ], { allKeys: true })
      await b.associations.bulkAdd([
        { cle: 'basilic-tomate', origine: 'catalogue', plantes1Ids: [basilic], plantes2Ids: [tomate], planteIds: [basilic, tomate], niveau: 'tradition' },
        { origine: 'jardinier', plantes1Ids: [feve], plantes2Ids: [tomate], planteIds: [feve, tomate], type: 'bonne', raison: 'à moi' },
      ])
    })
    const cible = nouvelleBase()
    const tomateLocale = await cible.plantes.add({ cle: 'tomate', nom: 'Tomate', origine: 'catalogue' })
    await cible.associations.add({ cle: 'basilic-tomate', origine: 'catalogue', plantes1Ids: [], plantes2Ids: [tomateLocale], planteIds: [tomateLocale] })
    const bilan = await importerDonnees(fichier, 'fusionner', cible)
    expect([bilan.ajoutes.associations, bilan.ignores.associations]).toEqual([1, 1])
    const feve = (await cible.plantes.where('nom').equals('Fève').first()).id
    const perso = await cible.associations.where('origine').equals('jardinier').first()
    expect([perso.plantes1Ids, perso.plantes2Ids, perso.planteIds]).toEqual([[feve], [tomateLocale], [feve, tomateLocale]])
  })

  it('a une règle de fusion pour chaque table du schéma actuel', () => {
    expect(Object.keys(REGLES_FUSION).sort()).toEqual([...tablesDuSchema(SCHEMAS.at(-1).version)].sort())
  })
})

describe('présentation', () => {
  it('nomme le fichier avec la date du jour, heure locale', () => {
    expect(nomFichierSauvegarde(new Date(2026, 11, 6, 23, 59))).toBe('potager-manager-sauvegarde-2026-12-06.json')
    expect(nomFichierSauvegarde(new Date(2027, 0, 5))).toBe('potager-manager-sauvegarde-2027-01-05.json')
  })

  it('résume le contenu du jardin d\'un fichier, sans les tables vides', () => {
    const fichier = { tables: { niveaux: [{ id: 1 }, { id: 2 }], planches: [{ id: 1 }], cuves: [], plantes: [{ id: 1 }], settings: [{ id: 1 }] } }
    expect(resumeSauvegarde(fichier)).toBe('2 niveaux, 1 planche, 1 plante')
    expect(resumeSauvegarde({ tables: {} })).toBe('aucune donnée de jardin')
  })
})
