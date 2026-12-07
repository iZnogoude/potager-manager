import { describe, it, expect } from 'vitest'
import Dexie from 'dexie'
import DONNEES from '../data/ravageurs.json'
import PLANTES from '../data/plantes.json'
import SOURCES from '../data/sources.json'
import { SCHEMAS, declarerSchema } from '../db/database.js'
import { exporterDonnees, importerDonnees } from '../db/sauvegarde.js'
import { synchroniserCatalogue } from './catalogue.js'
import {
  validerFiche, chargerRavageurs, synchroniserRavageurs, santeDeLaPlante, urlFiche,
} from './ravageurs.js'

const IDS = new Set(SOURCES.sources.map(s => s.id))
const PL = new Set(PLANTES.plantes.map(p => p.cle))
const RAV = new Set(['pucerons'])
let n = 0
const nouvelleBase = () => declarerSchema(new Dexie(`test-ravageurs-${++n}`), SCHEMAS)
async function basePrete() {
  const base = nouvelleBase()
  await synchroniserCatalogue(base)
  await synchroniserRavageurs(base)
  return base
}

const ravageur = (extra = {}) => ({
  cle: 'essai', categorie: 'ravageur', nom: 'Essai', source: 'snhf-ja', page: 'essai/',
  plantes: ['melon'], reconnaitre: ['Feuilles enroulées.'],
  methodes: [{ texte: 'Poser un filet.', niveau: 'reconnu' }], ...extra,
})
const auxiliaire = (extra = {}) => ({
  cle: 'aide', categorie: 'auxiliaire', nom: 'Aide', source: 'snhf-ja', page: 'aide/',
  contre: ['pucerons'], mange: 'Pucerons.', reconnaitre: ['Petit.'],
  methodes: [{ texte: 'Ne pas traiter.', niveau: 'reconnu' }], ...extra,
})
const raisons = f => validerFiche(f, IDS, PL, RAV).join(' ')

describe('refus d\'une fiche incomplète', () => {
  it('accepte une fiche complète', () => {
    expect(raisons(ravageur())).toBe('')
    expect(raisons(auxiliaire())).toBe('')
  })

  it.each([
    ['catégorie inconnue', { categorie: 'monstre' }, /catégorie/],
    ['sans source', { source: undefined }, /source manquante/],
    ['source inconnue', { source: 'inconnue' }, /source inconnue/],
    ['sans page', { page: '' }, /page/],
    ['sans signes', { reconnaitre: [] }, /reconnaissance/],
    ['sans méthode', { methodes: [] }, /méthode/],
    ['méthode sans niveau', { methodes: [{ texte: 'x' }] }, /niveau/],
    ['plante inconnue', { plantes: ['licorne'] }, /licorne/],
    ['ni plante ni large spectre', { plantes: [] }, /plante/],
  ])('refuse : %s', (_, extra, motif) => expect(raisons(ravageur(extra))).toMatch(motif))

  it('refuse un auxiliaire qui combat un ravageur inconnu ou ne dit pas ce qu\'il mange', () => {
    expect(raisons(auxiliaire({ contre: ['dragon'] }))).toMatch(/dragon/)
    expect(raisons(auxiliaire({ mange: '' }))).toMatch(/mange/)
  })

  it('écarte aussi les identifiants en double', () => {
    const { fiches, refusees } = chargerRavageurs({ fiches: [ravageur(), ravageur()] })
    expect(fiches).toHaveLength(1)
    expect(refusees[0].raisons.join()).toMatch(/double/)
  })
})

describe('jeu livré (src/data/ravageurs.json)', () => {
  it('est entièrement valide', () => {
    const { fiches, refusees } = chargerRavageurs()
    expect(refusees).toEqual([])
    expect(fiches).toHaveLength(DONNEES.fiches.length)
    const compte = c => fiches.filter(f => f.categorie === c).length
    expect(compte('ravageur') + compte('maladie')).toBe(22)
    expect(compte('auxiliaire')).toBe(15)
  })

  it('classe en tradition ce que la source dit non démontré, et en mythe le fil de cuivre', () => {
    const methodes = DONNEES.fiches.flatMap(f => f.methodes)
    expect(methodes.find(m => /cuivre/i.test(m.texte)).niveau).toBe('mythe')
    for (const m of methodes.filter(m => /macération|décoction|infusion|purin/i.test(m.texte))) {
      expect(m.niveau, m.texte).toBe('tradition')
    }
  })

  it('ne propose aucun pesticide minéral (cuivre, soufre)', () => {
    const conseils = DONNEES.fiches.flatMap(f => f.methodes).filter(m => m.niveau !== 'mythe')
    expect(conseils.filter(m => /cuivre|soufre|bouillie/i.test(m.texte))).toEqual([])
  })

  it('renvoie vers la fiche lue', () => {
    const f = DONNEES.fiches.find(f => f.cle === 'pieride-chou')
    expect(urlFiche(f)).toBe('https://www.jardiner-autrement.fr/fiches-techniques/chou-pieride/')
  })
})

describe('base', () => {
  it('relie les fiches aux plantes, sans doublon au second démarrage', async () => {
    const base = await basePrete()
    const avant = await base.ravageurs.count()
    expect(avant).toBe(DONNEES.fiches.length)
    expect(await synchroniserRavageurs(base)).toEqual({ ajoutees: 0, misesAJour: 0 })
    const carotte = await base.plantes.where('cle').equals('carotte').first()
    const liees = await base.ravageurs.where('planteIds').equals(carotte.id).toArray()
    expect(liees.map(f => f.cle)).toEqual(['mouche-carotte'])
  })

  it('depuis une plante : ses menaces, les menaces à large spectre, et les auxiliaires', async () => {
    const base = await basePrete()
    const fiches = await base.ravageurs.toArray()
    const melon = await base.plantes.where('cle').equals('melon').first()
    const s = santeDeLaPlante(melon.id, fiches)
    expect(s.menaces.map(f => f.cle)).toContain('pucerons')
    expect(s.largeSpectre.map(f => f.cle)).toContain('limaces')
    expect(s.menaces.map(f => f.cle)).not.toContain('limaces')
    const aides = s.auxiliaires.map(a => a.fiche.cle)
    expect(aides).toEqual(expect.arrayContaining(['coccinelles', 'syrphes', 'chrysopes']))
    expect(s.auxiliaires.find(a => a.fiche.cle === 'syrphes').contre).toContain('Pucerons')
  })

  it('l\'export et l\'import (remplacer ou fusionner) gardent les liens', async () => {
    const source = await basePrete()
    const fichier = await exporterDonnees(source)
    expect(fichier.tables.ravageurs).toHaveLength(DONNEES.fiches.length)

    const cible = nouvelleBase()
    // des identifiants de plantes différents de ceux du fichier
    await cible.plantes.add({ nom: 'Ma plante', origine: 'jardinier' })
    await synchroniserCatalogue(cible)
    await importerDonnees(fichier, 'fusionner', cible)
    const carotte = await cible.plantes.where('cle').equals('carotte').first()
    const liees = await cible.ravageurs.where('planteIds').equals(carotte.id).toArray()
    expect(liees.map(f => f.cle)).toEqual(['mouche-carotte'])
    expect(await cible.ravageurs.count()).toBe(DONNEES.fiches.length)
  })
})
