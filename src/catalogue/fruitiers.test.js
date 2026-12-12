import { describe, it, expect } from 'vitest'
import SOURCES from '../data/sources.json'
import { validerFiche, chargerFruitiers, fruitiersLivres, ficheDeLEssence, urlValeur, GROUPES } from './fruitiers.js'

const IDS = new Set(SOURCES.sources.map(s => s.id))
const raisons = f => validerFiche(f, IDS).join(' ')

const fiche = (extra = {}) => ({
  cle: 'essai', nom: 'Essai', groupe: 'arbre', mots: ['essai'],
  pages: { 'rhs-fruits': '/fruit/essai/grow-your-own' },
  espacement: [{ texte: '3 m.', source: 'rhs-fruits' }],
  taille: [{ texte: 'En hiver.', source: 'rhs-fruits' }],
  recolte: [{ texte: 'En été.', source: 'rhs-fruits' }],
  ...extra,
})

describe('refus d\'une fiche incomplète', () => {
  it('accepte une fiche complète', () => {
    expect(raisons(fiche())).toBe('')
  })

  it('refuse un nom, un groupe ou des mots de reconnaissance manquants', () => {
    expect(raisons(fiche({ nom: '' }))).toMatch(/nom/)
    expect(raisons(fiche({ groupe: 'legume' }))).toMatch(/groupe/)
    expect(raisons(fiche({ mots: [] }))).toMatch(/mots/)
  })

  it('refuse une valeur sans texte, sans source ou de source inconnue', () => {
    expect(raisons(fiche({ taille: [{ texte: '', source: 'rhs-fruits' }] }))).toMatch(/sans texte/)
    expect(raisons(fiche({ taille: [{ texte: 'Hiver.' }] }))).toMatch(/source/)
    expect(raisons(fiche({ taille: [{ texte: 'Hiver.', source: 'blog' }] }))).toMatch(/inconnue « blog »/)
  })

  it('exige la page lue quand la source est une collection de pages', () => {
    expect(raisons(fiche({ pages: {} }))).toMatch(/page/)
  })

  it('refuse une rubrique vide sans lacune nommée', () => {
    expect(raisons(fiche({ espacement: [] }))).toMatch(/espacement/)
    expect(raisons(fiche({ espacement: [], lacunes: ['Espacement absent de la page.'] }))).toBe('')
  })

  it('refuse un porte-greffe incohérent', () => {
    const pg = { nom: 'M9', vigueur: 'nanisant', hauteurM: { min: 1.8, max: 2.4 }, entreArbresM: { min: 3, max: 2.4 }, source: 'rhs-porte-greffes' }
    expect(raisons(fiche({ porteGreffes: [pg] }))).toMatch(/M9/)
    expect(raisons(fiche({ porteGreffes: [{ ...pg, entreArbresM: { min: 2.4, max: 3 } }] }))).toBe('')
  })
})

describe('jeu livré', () => {
  const { fiches, refusees } = fruitiersLivres()

  it('n\'a aucune fiche refusée', () => {
    expect(refusees).toEqual([])
  })

  it('couvre les arbres fruitiers, les petits fruits et les aromatiques vivaces', () => {
    for (const g of Object.keys(GROUPES)) expect(fiches.some(f => f.groupe === g)).toBe(true)
    expect(fiches.length).toBeGreaterThanOrEqual(23)
  })

  it('reprend les espacements RHS par porte-greffe (pommier M9 : 2,4-3 m)', () => {
    const m9 = fiches.find(f => f.cle === 'pommier').porteGreffes.find(p => p.nom === 'M9')
    expect(m9.entreArbresM).toEqual({ min: 2.4, max: 3 })
    expect(m9.entreRangsM).toEqual({ min: 3.6, max: 3.6 })
  })

  it('signale l\'avis divergent sur la taille des arbres à noyau', () => {
    const prunier = fiches.find(f => f.cle === 'prunier')
    expect(prunier.taille.some(v => v.divergent && v.source === 'ca-bulletin-8')).toBe(true)
  })

  it('refuse les identifiants en double', () => {
    const r = chargerFruitiers({ fiches: [fiche(), fiche()] })
    expect(r.fiches).toHaveLength(1)
    expect(r.refusees[0].raisons.join()).toMatch(/double/)
  })
})

describe('arbre du plan relié à sa fiche', () => {
  const { fiches } = fruitiersLivres()
  const cle = essence => ficheDeLEssence(essence, fiches)?.cle ?? null

  it('reconnaît l\'essence saisie, accents, pluriel et variété compris', () => {
    expect(cle('Pommier')).toBe('pommier')
    expect(cle('  pommiers Reine des reinettes')).toBe('pommier')
    expect(cle('Pêcher')).toBe('pecher')
    expect(cle('PECHER')).toBe('pecher')
    expect(cle('Nectarinier')).toBe('pecher')
    expect(cle('Griottier')).toBe('cerisier')
    expect(cle('Laurier-sauce')).toBe('laurier-sauce')
    expect(cle('Groseillier à maquereau')).toBe('groseillier-maquereau')
    expect(cle('Groseillier rouge')).toBe('groseillier')
    expect(cle('Cassis')).toBe('cassissier')
    expect(cle('Ronce à mûres sans épines')).toBe('ronce')
  })

  it('ne relie pas un arbre sans fiche, ni un homonyme', () => {
    expect(cle('Chêne')).toBeNull()
    expect(cle('')).toBeNull()
    expect(cle(undefined)).toBeNull()
    expect(cle('Laurier rose')).toBeNull()
    expect(cle('Pommeraie')).toBeNull()
    expect(cle('Mûrier blanc')).toBeNull()
  })
})

describe('lien de citation', () => {
  it('ajoute la page lue à l\'adresse de la source', () => {
    const f = fiche()
    expect(urlValeur(f, f.taille[0])).toBe('https://www.rhs.org.uk/fruit/essai/grow-your-own')
    expect(urlValeur(f, { texte: 'x', source: 'rhs-porte-greffes' })).toBe('https://www.rhs.org.uk/fruit/fruit-trees/rootstocks')
    expect(urlValeur(f, { texte: 'x', source: 'rhs-fruits', page: '/fruit/autre/grow-your-own' })).toBe('https://www.rhs.org.uk/fruit/autre/grow-your-own')
  })
})
