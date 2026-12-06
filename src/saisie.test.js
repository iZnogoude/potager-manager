import { describe, it, expect } from 'vitest'
import { BORNES, lireNombre, lireChamps, lireGps, formaterGps, texteSaisie } from './saisie'

const b = { libelle: 'Longueur', min: 1, max: 100, unite: 'm' }

describe('lireNombre', () => {
  it('accepte un nombre dans les bornes, saisi en texte ou en nombre', () => {
    expect(lireNombre('30', b)).toEqual({ ok: true, valeur: 30 })
    expect(lireNombre(12.5, b)).toEqual({ ok: true, valeur: 12.5 })
    expect(lireNombre('1', b).ok && lireNombre('100', b).ok).toBe(true) // bornes incluses
  })

  it('accepte la virgule décimale', () => {
    expect(lireNombre('2,5', b)).toEqual({ ok: true, valeur: 2.5 })
  })

  it('refuse hors bornes avec un message compréhensible', () => {
    const r = lireNombre('0', b)
    expect(r.ok).toBe(false)
    expect(r.message).toBe('Longueur : saisir un nombre entre 1 et 100 m.')
    expect(lireNombre('101', b).ok).toBe(false)
    expect(lireNombre('-5', b).ok).toBe(false)
  })

  it('refuse le texte, NaN, Infinity et les valeurs vides quand le champ est obligatoire', () => {
    for (const v of ['abc', '', '  ', null, undefined, NaN, Infinity, '1e999']) {
      const r = lireNombre(v, b)
      expect(r.ok).toBe(false)
      expect(r.message).toContain('Longueur')
    }
  })

  it('un champ facultatif vide vaut null, mais une valeur saisie reste contrôlée', () => {
    for (const v of ['', '  ', null, undefined]) {
      expect(lireNombre(v, b, { optionnel: true })).toEqual({ ok: true, valeur: null })
    }
    expect(lireNombre('500', b, { optionnel: true }).ok).toBe(false)
    expect(lireNombre('abc', b, { optionnel: true }).ok).toBe(false)
  })

  it('refuse une décimale quand un entier est demandé', () => {
    const r = lireNombre('2.5', { libelle: 'Poules', min: 1, max: 50 }, { entier: true })
    expect(r.ok).toBe(false)
    expect(r.message).toBe('Poules : saisir un nombre entier entre 1 et 50.')
  })

  it("n'affiche pas d'unité quand il n'y en a pas", () => {
    expect(lireNombre('x', { libelle: 'Niveau', min: 0, max: 5 }).message).toBe('Niveau : saisir un nombre entre 0 et 5.')
  })
})

describe('lireChamps', () => {
  it('renvoie toutes les valeurs quand tout est valide', () => {
    const r = lireChamps({
      longueur: { texte: '30', borne: BORNES.longueurTerrainM },
      lat: { texte: '', borne: BORNES.latitude, optionnel: true },
    })
    expect(r.ok).toBe(true)
    expect(r.valeurs).toEqual({ longueur: 30, lat: null })
  })

  it('signale le premier champ refusé, sans valeurs', () => {
    const r = lireChamps({
      longueur: { texte: 'abc', borne: BORNES.longueurTerrainM },
      largeur: { texte: '0', borne: BORNES.largeurTerrainM },
    })
    expect(r.ok).toBe(false)
    expect(r.message).toContain(BORNES.longueurTerrainM.libelle)
    expect(r.valeurs).toBeUndefined()
  })
})

describe('BORNES', () => {
  it('chaque borne est cohérente (min < max, libellé présent)', () => {
    for (const [nom, bn] of Object.entries(BORNES)) {
      expect(bn.libelle, nom).toBeTruthy()
      expect(bn.min, nom).toBeLessThan(bn.max)
    }
  })
  it('couvre dimensions, altitudes, capacités et hauteurs', () => {
    for (const k of ['longueurTerrainM', 'largeurTerrainM', 'altitudeNiveauCm', 'capaciteCuveL', 'hauteurCuveCm', 'hauteurSupportCm', 'hauteurArbreCm', 'latitude', 'longitude', 'altitudeGpsM']) {
      expect(BORNES[k], k).toBeDefined()
    }
  })
})

describe('texteSaisie', () => {
  it('reprend un nombre enregistré, et vide un champ absent ou corrompu (NaN hérité)', () => {
    expect(texteSaisie(43.5)).toBe(43.5)
    expect(texteSaisie(0)).toBe(0)
    for (const v of [undefined, null, NaN, Infinity, '']) expect(texteSaisie(v)).toBe('')
  })
})

describe('formaterGps', () => {
  it('affiche « non renseigné » quand la position est vide, jamais NaN', () => {
    for (const g of [undefined, {}, { lat: null, lon: null }, { lat: NaN, lon: NaN, altitude: NaN }]) {
      expect(formaterGps(g)).toBe('Non renseigné')
    }
  })
  it('affiche latitude, longitude et altitude quand elles existent', () => {
    expect(formaterGps({ lat: 43.5241, lon: 1.0823, altitude: 280 })).toBe('43.5241, 1.0823 · 280 m')
  })
  it("omet l'altitude absente", () => {
    expect(formaterGps({ lat: 43.5, lon: 1, altitude: null })).toBe('43.5000, 1.0000')
  })
})

describe('lireGps', () => {
  it('accepte une position entièrement vide : rien de saisi, rien de stocké', () => {
    expect(lireGps('', '', '')).toEqual({ ok: true, valeurs: { lat: null, lon: null, altitude: null } })
  })
  it('accepte latitude et longitude, altitude facultative', () => {
    expect(lireGps('43.5', '1,08', '')).toEqual({ ok: true, valeurs: { lat: 43.5, lon: 1.08, altitude: null } })
    expect(lireGps('43.5', '1.08', '280').valeurs.altitude).toBe(280)
  })
  it('refuse une latitude sans longitude, et inversement', () => {
    for (const [a, o] of [['43.5', ''], ['', '1.08']]) {
      const r = lireGps(a, o, '')
      expect(r.ok).toBe(false)
      expect(r.message).toMatch(/latitude et la longitude/i)
    }
  })
  it('refuse les valeurs hors bornes', () => {
    expect(lireGps('91', '1', '').ok).toBe(false)
    expect(lireGps('43', '181', '').ok).toBe(false)
    expect(lireGps('43', '1', '99999').ok).toBe(false)
  })
})
