import { describe, it, expect } from 'vitest'
import {
  chargerChaleur, CONSEILS_CHALEUR, THEMES_CHALEUR, LACUNES_CHALEUR, SEUIL_OMBRAGE,
  toleranceDe, conseilsChaleur,
} from './chaleur.js'
import { sourceDe } from './catalogue/catalogue.js'

const c = (o = {}) => ({ cle: 'x', theme: 'arrosage', texte: 'Arroser le matin.', niveau: 'reconnu', sources: ['rhs-arrosage'], ...o })

describe('conseils chaleur et sécheresse (F1.13, #25)', () => {
  it('livre des conseils pour chaque thème, aucun refusé, chacun avec niveau et sources connues', () => {
    expect(chargerChaleur().refuses).toEqual([])
    for (const t of THEMES_CHALEUR) {
      expect(CONSEILS_CHALEUR.some(x => x.theme === t.cle)).toBe(true)
    }
    for (const x of CONSEILS_CHALEUR) {
      expect(x.sources.length).toBeGreaterThan(0)
      for (const id of x.sources) expect(sourceDe(id)).not.toBeNull()
    }
  })

  it('classe en mythe la brûlure des feuilles par les gouttes au soleil', () => {
    const mythe = CONSEILS_CHALEUR.find(x => x.cle === 'gouttes-brulure')
    expect(mythe.niveau).toBe('mythe')
    expect(mythe.sources).toContain('egri-2010')
  })

  it('refuse un conseil sans source, avec une source inconnue, un thème ou un niveau inconnu', () => {
    const raisons = o => chargerChaleur({ conseils: [c(o)] }).refuses[0]?.raisons.join() ?? ''
    expect(raisons({ sources: [] })).toContain('sans source')
    expect(raisons({ sources: ['inconnue'] })).toContain('source inconnue')
    expect(raisons({ theme: 'lune' })).toContain('thème')
    expect(raisons({ niveau: 'certain' })).toContain('niveau')
    expect(raisons({ texte: ' ' })).toContain('texte')
    expect(chargerChaleur({ conseils: [c()] }).conseils).toHaveLength(1)
  })

  it('ne garde une tolérance par plante que si chaque valeur est sourcée', () => {
    const r = chargerChaleur({ conseils: [], tolerance: [
      { plante: 'tomate', valeurs: [{ texte: 'Nouaison réduite.', niveau: 'prouve', source: 'inconnue' }] },
    ] })
    expect(r.tolerance).toEqual([])
    expect(r.refuses[0].raisons.join()).toContain('source inconnue')
  })

  it('la tomate a un seuil de nouaison sourcé ; les plantes sans seuil sont des lacunes', () => {
    const tomate = toleranceDe('tomate')
    expect(tomate.seuilC.valeur).toBe(30)
    expect(sourceDe(tomate.seuilC.source).niveau).toBe('prouve')
    expect(toleranceDe('poivron').seuilC).toBeUndefined()
    expect(toleranceDe('poivron').valeurs.length).toBeGreaterThan(0)
    expect(toleranceDe('laitue')).toBeNull()
    expect(LACUNES_CHALEUR.length).toBeGreaterThan(0)
  })
})

describe('point d\'accroche des alertes canicule', () => {
  it('sans prévision : tous les conseils, pas de consigne d\'ombrage chiffrée', () => {
    const r = conseilsChaleur()
    expect(r.conseils).toHaveLength(CONSEILS_CHALEUR.length)
    expect(r.ombrer).toBeNull()
    expect(r.plantes).toEqual([])
  })

  it('demande d\'ombrer à partir du seuil sourcé', () => {
    expect(SEUIL_OMBRAGE.valeur).toBe(32)
    expect(conseilsChaleur({ tmaxC: 31 }).ombrer).toBe(false)
    expect(conseilsChaleur({ tmaxC: 32 }).ombrer).toBe(true)
  })

  it('signale les plantes cultivées dont le seuil est dépassé, et les lacunes', () => {
    const r = conseilsChaleur({ tmaxC: 33, plantes: ['tomate', 'poivron', 'laitue', 'tomate'] })
    expect(r.plantes).toEqual([
      expect.objectContaining({ cle: 'tomate', seuilC: 30, depasse: true }),
      expect.objectContaining({ cle: 'poivron', seuilC: null, depasse: null }),
    ])
    expect(r.sansDonnee).toEqual(['laitue'])
    expect(conseilsChaleur({ tmaxC: 28, plantes: ['tomate'] }).plantes[0].depasse).toBe(false)
  })
})
