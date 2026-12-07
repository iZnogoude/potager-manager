import { describe, it, expect } from 'vitest'
import { plage, semainesGelee, miseEnPlace, germination, kc, recolte, valeurSimple } from './format.js'

describe('mise en forme des valeurs du catalogue', () => {
  it('écrit une plage ou une valeur unique, avec la virgule décimale', () => {
    expect(plage({ min: 10, max: 15 }, 'cm')).toBe('10 à 15 cm')
    expect(plage({ min: 46, max: 46 }, 'cm')).toBe('46 cm')
    expect(plage({ min: 0.6, max: 0.6 }, 'cm')).toBe('0,6 cm')
    expect(plage({ min: 2, max: null }, 'sem.')).toBe('au moins 2 sem.')
    expect(plage(undefined, 'cm')).toBeNull()
  })

  it('situe une période par rapport à la dernière gelée', () => {
    expect(semainesGelee({ min: -4, max: -2 })).toBe('2 à 4 semaines avant la dernière gelée')
    expect(semainesGelee({ min: -4, max: -4 })).toBe('4 semaines avant la dernière gelée')
    expect(semainesGelee({ min: 1, max: 2 })).toBe('1 à 2 semaines après la dernière gelée')
    expect(semainesGelee({ min: 1, max: 1 })).toBe('1 semaine après la dernière gelée')
    expect(semainesGelee({ min: 0, max: null })).toBe('après la dernière gelée')
    expect(semainesGelee({ min: 2, max: null })).toBe('2 semaines ou plus après la dernière gelée')
    expect(semainesGelee({ min: 0, max: 0 })).toBe('à la date de dernière gelée')
    expect(semainesGelee({ min: -1, max: 2 })).toBe('de 1 semaine avant à 2 semaines après la dernière gelée')
  })

  it('décrit chaque façon de mettre en place', () => {
    expect(miseEnPlace({ mode: 'repiquage', semaines: { min: 1, max: 2 } })).toBe('Repiquer 1 à 2 semaines après la dernière gelée')
    expect(miseEnPlace({ mode: 'semis', solMinC: 16 })).toBe('Semer en place quand le sol atteint 16 °C')
    expect(miseEnPlace({ mode: 'semis', condition: 'sol-degele' })).toBe('Semer en place dès que le sol est dégelé')
    expect(miseEnPlace({ mode: 'plantation', semaines: { min: -2, max: -1 } })).toBe('Planter 1 à 2 semaines avant la dernière gelée')
  })

  it('résume la germination, les Kc et la récolte', () => {
    expect(germination({ min: 10, plageOptimale: { min: 16, max: 29 }, optimum: 29, max: 35 }))
      .toBe('min. 10 °C · optimum 29 °C (plage 16 à 29 °C) · max. 35 °C')
    expect(germination({ min: 4 })).toBe('min. 4 °C')
    expect(kc({ ini: 0.6, mid: 1.15, end: { min: 0.7, max: 0.9 } })).toBe('initial 0,6 · pleine croissance 1,15 · fin 0,7 à 0,9')
    expect(recolte({ min: 65, max: 65, depuis: 'repiquage' })).toBe('65 jours après le repiquage')
    expect(recolte({ min: 60, max: 90, depuis: 'semis' })).toBe('60 à 90 jours après le semis')
  })

  it('traduit les valeurs codées', () => {
    expect(valeurSimple('groupeRotation', 'hors-rotation')).toBe('hors rotation')
    expect(valeurSimple('rusticite', 'tres-frileuse')).toBe('très frileuse')
    expect(valeurSimple('frileuse', true)).toBe('oui, craint le gel')
    expect(valeurSimple('frileuse', false)).toBe('non')
    expect(valeurSimple('famille', 'Apiacées')).toBe('Apiacées')
  })
})
