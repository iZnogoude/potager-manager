import { describe, it, expect } from 'vitest'
import { positionSoleil, ombreArbre, ombresPortees } from './ombres.js'

// Valeurs attendues tirées de la géométrie, pas du code : à midi solaire, le soleil culmine
// plein sud (hémisphère nord) à 90° − latitude + déclinaison ; la déclinaison vaut environ 0°
// aux équinoxes et ±23,44° (inclinaison de l'axe terrestre) aux solstices.
const INCLINAISON = 23.44

// Point le plus haut de la journée (UTC), cherché minute par minute par l'entrée publique
function culmination(jour, lat, lon) {
  let meilleur = null
  for (let m = 0; m < 24 * 60; m++) {
    const date = new Date(`${jour}T00:00:00Z`)
    date.setUTCMinutes(m)
    const s = positionSoleil({ date, lat, lon })
    if (!meilleur || s.hauteurDeg > meilleur.hauteurDeg) meilleur = { ...s, minute: m }
  }
  return meilleur
}

describe('position du soleil', () => {
  it('à l’équinoxe, culmine plein sud à 90° − latitude', () => {
    const s = culmination('2025-03-20', 45, 0)
    expect(s.hauteurDeg).toBeCloseTo(45, 0)
    expect(Math.abs(s.azimutDeg - 180)).toBeLessThan(1)
  })

  it('aux solstices, culmine à 90° − latitude ± 23,44°', () => {
    expect(culmination('2025-06-21', 45, 0).hauteurDeg).toBeCloseTo(45 + INCLINAISON, 0)
    expect(culmination('2025-12-21', 45, 0).hauteurDeg).toBeCloseTo(45 - INCLINAISON, 0)
  })

  it('suit la longitude : culmine plus tôt à l’est', () => {
    // 15° de longitude = 1 heure de décalage
    const ouest = culmination('2025-03-20', 45, 0)
    const est = culmination('2025-03-20', 45, 15)
    expect(ouest.minute - est.minute).toBeGreaterThanOrEqual(59)
    expect(ouest.minute - est.minute).toBeLessThanOrEqual(61)
  })

  it('dans l’hémisphère sud, culmine plein nord', () => {
    const s = culmination('2025-06-21', -34, 18)
    const ecartAuNord = Math.min(s.azimutDeg, 360 - s.azimutDeg)
    expect(ecartAuNord).toBeLessThan(1)
    expect(s.hauteurDeg).toBeCloseTo(90 - 34 - INCLINAISON, 0)
  })

  it('à l’équinoxe, se lève à l’est et se couche à l’ouest', () => {
    // Instants où la hauteur change de signe (pas d'une minute)
    const passages = []
    let avant = null
    for (let m = 0; m < 24 * 60; m++) {
      const date = new Date('2025-03-20T00:00:00Z'); date.setUTCMinutes(m)
      const s = positionSoleil({ date, lat: 45, lon: 0 })
      if (avant && Math.sign(avant.hauteurDeg) !== Math.sign(s.hauteurDeg)) passages.push(s)
      avant = s
    }
    expect(passages).toHaveLength(2)
    expect(Math.abs(passages[0].azimutDeg - 90)).toBeLessThan(1.5)
    expect(Math.abs(passages[1].azimutDeg - 270)).toBeLessThan(1.5)
  })

  it('sous l’horizon la nuit', () => {
    expect(positionSoleil({ date: new Date('2025-06-21T00:00:00Z'), lat: 45, lon: 0 }).hauteurDeg).toBeLessThan(0)
  })
})

// Couronne = boule de rayon R dont le sommet est à la hauteur H de l'arbre (choix de John) :
// son centre est à H − R ; l'ombre d'une boule sur le sol est une ellipse de demi-largeur R
// et de demi-longueur R / sin(hauteur du soleil), centrée à (H − R) / tan(hauteur) du pied.
describe('ombre d’un arbre', () => {
  const chene = { id: 1, x: 1000, y: 1000, hauteurCm: 800, rayonCouronneM: 3 }

  it('soleil plein sud à 45° : ombre vers le nord, centre à H − R du pied', () => {
    const o = ombreArbre(chene, { hauteurDeg: 45, azimutDeg: 180 }, 0)
    expect(o.centre.x).toBeCloseTo(1000, 6)
    expect(o.centre.y).toBeCloseTo(1500, 6)
    expect(o.direction.x).toBeCloseTo(0, 6)
    expect(o.direction.y).toBeCloseTo(1, 6)
    expect(o.demiLargeur).toBeCloseTo(300, 6)
    expect(o.demiLongueur).toBeCloseTo(424.264, 2) // 300 / sin 45°
    expect(o.pied).toEqual({ x: 1000, y: 1000 })
  })

  it('soleil bas (30°) : ombre plus longue', () => {
    const o = ombreArbre(chene, { hauteurDeg: 30, azimutDeg: 180 }, 0)
    expect(o.centre.y - 1000).toBeCloseTo(866.025, 2) // 500 / tan 30°
    expect(o.demiLongueur).toBeCloseTo(600, 6) // 300 / sin 30°
  })

  it('soleil à l’est : ombre vers l’ouest', () => {
    const o = ombreArbre(chene, { hauteurDeg: 45, azimutDeg: 90 }, 0)
    expect(o.centre.x).toBeCloseTo(500, 6)
    expect(o.centre.y).toBeCloseTo(1000, 6)
  })

  it('suit l’orientation du plan : nord tourné de 90°, le nord est à droite', () => {
    const o = ombreArbre(chene, { hauteurDeg: 45, azimutDeg: 180 }, 90)
    expect(o.centre.x).toBeCloseTo(1500, 6)
    expect(o.centre.y).toBeCloseTo(1000, 6)
  })

  it('arbre moins haut que sa couronne n’est large : la boule pose au sol', () => {
    const o = ombreArbre({ ...chene, hauteurCm: 200 }, { hauteurDeg: 45, azimutDeg: 180 }, 0)
    expect(o.centre.y).toBeCloseTo(1000, 6)
  })
})

describe('ombres du terrain', () => {
  const terrain = { lat: 45, lon: 0, nord: 0 }
  const arbres = [
    { id: 1, x: 1000, y: 1000, hauteurCm: 800, rayonCouronneM: 3 },
    { id: 2, hauteurCm: 500, rayonCouronneM: 2 }, // pas encore placé sur le plan
  ]

  it('sans position du terrain : pas de calcul, et dit pourquoi', () => {
    const r = ombresPortees({ terrain: { nord: 0 }, arbres, date: new Date('2025-06-21T12:00:00Z') })
    expect(r).toEqual({ raison: 'position', soleil: null, ombres: [] })
  })

  it('la nuit : soleil couché, pas d’ombre', () => {
    const r = ombresPortees({ terrain, arbres, date: new Date('2025-06-21T00:00:00Z') })
    expect(r.raison).toBe('nuit')
    expect(r.ombres).toEqual([])
    expect(r.soleil.hauteurDeg).toBeLessThan(0)
  })

  it('le jour : une ombre par arbre placé, vers le nord à midi', () => {
    const r = ombresPortees({ terrain, arbres, date: new Date('2025-06-21T12:00:00Z') })
    expect(r.raison).toBeNull()
    expect(r.ombres.map(o => o.arbreId)).toEqual([1])
    expect(r.ombres[0].centre.y).toBeGreaterThan(1000)
  })
})
