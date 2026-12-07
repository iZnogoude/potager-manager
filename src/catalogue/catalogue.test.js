import { describe, it, expect } from 'vitest'
import Dexie from 'dexie'
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'
import { SCHEMAS, declarerSchema } from '../db/database.js'
import {
  CHAMPS_SOURCES, validerPlante, chargerCatalogue, synchroniserCatalogue,
  corrigerPlante, retablirPlante, migrerPlanteV2, ANCIENNES_PLANTES, sourceDe,
} from './catalogue.js'

const IDS = new Set(SOURCES.sources.map(s => s.id))
let n = 0
const nouvelleBase = (schemas = SCHEMAS) => declarerSchema(new Dexie(`test-catalogue-${++n}`), schemas)

const fiche = (extra = {}) => ({
  cle: 'essai', nom: 'Essai',
  famille: { valeur: 'Solanacées', source: 'gbif' },
  espacementCm: { min: 10, max: 15, source: 'csu-720' },
  ...extra,
})

describe('catalogue livré (src/data/plantes.json)', () => {
  it('contient les 33 légumes de départ et 8 plantes compagnes, toutes valides', () => {
    const { plantes, refusees } = chargerCatalogue()
    expect(refusees).toEqual([])
    expect(plantes).toHaveLength(41)
  })

  it('a des identifiants uniques, en minuscules sans espace', () => {
    const cles = PLANTES.plantes.map(p => p.cle)
    expect(new Set(cles).size).toBe(cles.length)
    for (const c of cles) expect(c).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('cite uniquement des sources décrites dans sources.json, chacune avec un niveau de preuve connu', () => {
    for (const s of SOURCES.sources) {
      expect(SOURCES.niveaux[s.niveau], s.id).toBeDefined()
      expect(s.titre && s.court && s.auteur && s.url && s.consulteLe, s.id).toBeTruthy()
    }
    for (const p of PLANTES.plantes) {
      for (const champ of CHAMPS_SOURCES) {
        if (p[champ] !== undefined) expect(IDS.has(p[champ].source), `${p.cle}.${champ}`).toBe(true)
      }
    }
  })

  it('exprime semis et plantation en semaines par rapport à la dernière gelée', () => {
    const tomate = PLANTES.plantes.find(p => p.cle === 'tomate')
    expect(tomate.miseEnPlace.options).toEqual([{ mode: 'repiquage', semaines: { min: 1, max: 2 } }])
    expect(tomate.semisAbri.semaines).toEqual({ min: 6, max: 8 })
  })
})

describe('validation d\'une fiche', () => {
  it('accepte une fiche dont chaque valeur porte une source connue', () => {
    expect(validerPlante(fiche(), IDS)).toEqual([])
  })

  it('refuse une valeur sans source', () => {
    const r = validerPlante(fiche({ profondeurCm: { min: 1, max: 1 } }), IDS)
    expect(r.join(' ')).toMatch(/profondeurCm.*sans source/)
  })

  it('refuse une source inconnue', () => {
    const r = validerPlante(fiche({ famille: { valeur: 'X', source: 'blog-inconnu' } }), IDS)
    expect(r.join(' ')).toMatch(/famille.*source inconnue « blog-inconnu »/)
  })

  it('refuse une fiche sans identifiant ou sans nom', () => {
    expect(validerPlante(fiche({ cle: '' }), IDS).join(' ')).toMatch(/identifiant/)
    expect(validerPlante(fiche({ nom: ' ' }), IDS).join(' ')).toMatch(/nom/)
  })

  it('écarte au chargement les fiches refusées et dit pourquoi', () => {
    const donnees = { version: 1, plantes: [fiche(), fiche({ cle: 'mauvaise', kc: { ini: 0.5, mid: 1, end: { min: 1, max: 1 } } })] }
    const { plantes, refusees } = chargerCatalogue(donnees, SOURCES)
    expect(plantes.map(p => p.cle)).toEqual(['essai'])
    expect(refusees).toEqual([{ cle: 'mauvaise', raisons: ['kc : valeur sans source'] }])
  })

  it('refuse un identifiant en double', () => {
    const { plantes, refusees } = chargerCatalogue({ version: 1, plantes: [fiche(), fiche()] }, SOURCES)
    expect(plantes).toHaveLength(1)
    expect(refusees[0].raisons[0]).toMatch(/en double/)
  })
})

describe('synchronisation avec la base', () => {
  const catalogue = [fiche(), fiche({ cle: 'autre', nom: 'Autre' })]

  it('ajoute les plantes du catalogue absentes, marquées « catalogue »', async () => {
    const base = nouvelleBase()
    const bilan = await synchroniserCatalogue(base, catalogue)
    const lignes = await base.plantes.toArray()
    expect(lignes.map(l => [l.cle, l.origine, l.modifie])).toEqual([['essai', 'catalogue', false], ['autre', 'catalogue', false]])
    expect(bilan).toEqual({ ajoutees: 2, misesAJour: 0 })
    expect(await synchroniserCatalogue(base, catalogue)).toEqual({ ajoutees: 0, misesAJour: 0 })
  })

  it('met à jour une fiche du catalogue non modifiée, en gardant son identifiant', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, catalogue)
    const id = (await base.plantes.where('cle').equals('essai').first()).id
    const corrige = [fiche({ espacementCm: { min: 20, max: 25, source: 'csu-720' } })]
    expect(await synchroniserCatalogue(base, corrige)).toEqual({ ajoutees: 0, misesAJour: 1 })
    const ligne = await base.plantes.get(id)
    expect(ligne.espacementCm.min).toBe(20)
  })

  it('ne touche jamais une fiche corrigée par le jardinier ni une plante à lui', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, catalogue)
    const id = (await base.plantes.where('cle').equals('essai').first()).id
    await corrigerPlante(base, id, { espacementCm: { min: 30, max: 30 } })
    const perso = await base.plantes.add({ nom: 'Ma plante', origine: 'jardinier' })
    await synchroniserCatalogue(base, [fiche({ espacementCm: { min: 99, max: 99, source: 'csu-720' } })])
    const ligne = await base.plantes.get(id)
    expect(ligne.modifie).toBe(true)
    expect(ligne.espacementCm).toEqual({ min: 30, max: 30, source: 'jardinier' })
    expect(await base.plantes.get(perso)).toEqual({ id: perso, nom: 'Ma plante', origine: 'jardinier' })
  })

  it('ne remet pas une plante du catalogue que le jardinier a retirée', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, catalogue)
    const id = (await base.plantes.where('cle').equals('essai').first()).id
    await base.plantes.update(id, { retiree: true })
    await synchroniserCatalogue(base, catalogue)
    expect(await base.plantes.where('cle').equals('essai').count()).toBe(1)
    expect((await base.plantes.get(id)).retiree).toBe(true)
  })

  it('rétablit la fiche du catalogue après une correction', async () => {
    const base = nouvelleBase()
    await synchroniserCatalogue(base, catalogue)
    const id = (await base.plantes.where('cle').equals('essai').first()).id
    await corrigerPlante(base, id, { nom: 'Renommée' })
    await retablirPlante(base, id, catalogue)
    const ligne = await base.plantes.get(id)
    expect([ligne.nom, ligne.modifie, ligne.espacementCm.source]).toEqual(['Essai', false, 'csu-720'])
  })
})

describe('correction par le jardinier', () => {
  it('marque chaque valeur saisie comme « jardinier » et la fiche comme modifiée', async () => {
    const base = nouvelleBase()
    const id = await base.plantes.add({ ...fiche(), origine: 'catalogue', modifie: false })
    await corrigerPlante(base, id, { famille: { valeur: 'Apiacées' }, profondeurCm: null })
    const ligne = await base.plantes.get(id)
    expect(ligne.famille).toEqual({ valeur: 'Apiacées', source: 'jardinier' })
    expect(ligne.profondeurCm).toBeUndefined()
    expect(ligne.modifie).toBe(true)
    expect(sourceDe('jardinier').niveau).toBe('non-source')
  })
})

describe('migration des anciennes plantes de départ (schéma 2)', () => {
  it('remplace sur place les 8 anciennes plantes qui ont une fiche, en gardant leur identifiant', () => {
    const tomate = migrerPlanteV2({ id: 1, nom: 'Tomate', famille: 'Solanacée', semisDebut: 2, besoinsEau: 'élevé' })
    expect(tomate.id).toBe(1)
    expect(tomate.cle).toBe('tomate')
    expect(tomate.origine).toBe('catalogue')
    expect(tomate.modifie).toBe(false)
    expect(tomate.semisDebut).toBeUndefined()
    expect(tomate.famille.source).toBe('gbif')
    expect(Object.keys(ANCIENNES_PLANTES)).toHaveLength(8)
    expect(migrerPlanteV2({ id: 9, nom: 'Chou kale', famille: 'Brassicacée', semisDebut: 4 }).cle).toBe('chou-frise')
  })

  it('garde les autres plantes telles quelles, comme plantes du jardinier', () => {
    const ail = { id: 7, nom: 'Ail rose de Lautrec', famille: 'Alliacée', notes: 'IGP local', semisDebut: null }
    expect(migrerPlanteV2(ail)).toEqual({ ...ail, origine: 'jardinier' })
    const perso = { id: 12, nom: 'Nouvelle plante', famille: '', besoinsEau: 'moyen' }
    expect(migrerPlanteV2(perso)).toEqual({ ...perso, origine: 'jardinier' })
  })

  it('ne remplace pas une plante du jardinier qui porterait le même nom sans être une ancienne fiche', () => {
    const perso = { id: 3, nom: 'Tomate', famille: '' }
    expect(migrerPlanteV2(perso)).toEqual({ ...perso, origine: 'jardinier' })
  })

  it('s\'applique en ouvrant une base de la version 1', async () => {
    const nom = `test-catalogue-migration-${++n}`
    const v1 = declarerSchema(new Dexie(nom), SCHEMAS, 1)
    await v1.plantes.bulkAdd([
      { nom: 'Tomate', famille: 'Solanacée', semisDebut: 2, semisFin: 3 },
      { nom: 'Ail rose de Lautrec', famille: 'Alliacée', semisDebut: null, notes: 'IGP local' },
    ])
    v1.close()
    const v2 = declarerSchema(new Dexie(nom), SCHEMAS)
    await v2.open()
    const [tomate, ail] = await v2.plantes.toArray()
    expect([tomate.id, tomate.cle, tomate.origine]).toEqual([1, 'tomate', 'catalogue'])
    expect([ail.id, ail.origine, ail.notes]).toEqual([2, 'jardinier', 'IGP local'])
    expect(await v2.plantes.where('cle').equals('tomate').count()).toBe(1)
    v2.close()
  })
})
