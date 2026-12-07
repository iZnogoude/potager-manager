import { describe, it, expect } from 'vitest'
import { ZONES, TYPES_SECTEUR, DIRECTIONS, nomSecteur, decrireSecteur, vecteur, libelleZone } from './zones.js'

describe('zones et secteurs', () => {
  it('six zones, de la maison (0) à la zone sauvage (5)', () => {
    expect(ZONES.map(z => z.numero)).toEqual([0, 1, 2, 3, 4, 5])
    expect(libelleZone(1)).toMatch(/^Zone 1 .*quotidienne/i)
    expect(libelleZone(null)).toBeNull()
  })

  it('les quatre secteurs du CDC', () => {
    expect(TYPES_SECTEUR.map(t => t.cle)).toEqual(['vent', 'soleil', 'ruissellement', 'gel'])
  })

  it('décrit un secteur par ce que le jardinier a noté', () => {
    expect(decrireSecteur({ type: 'vent', direction: 315 })).toBe('Vient du nord-ouest')
    expect(decrireSecteur({ type: 'soleil', lever: 90, coucher: 270 })).toBe('Se lève à l’est, se couche à l’ouest')
    expect(decrireSecteur({ type: 'ruissellement', direction: 180 })).toBe('S’écoule vers le sud')
    expect(decrireSecteur({ type: 'gel', rayonM: 3 })).toBe('Rayon 3 m')
  })

  it('ne devine pas une direction non renseignée', () => {
    expect(decrireSecteur({ type: 'vent' })).toBe('Direction à préciser')
    expect(decrireSecteur({ type: 'soleil', lever: 90 })).toBe('Lever et coucher à préciser')
  })

  it('nomme un secteur', () => {
    expect(nomSecteur({ type: 'gel' })).toBe('Creux de gel')
  })

  it('oriente un cap sur le plan en tenant compte du nord du terrain', () => {
    // Écran : x vers la droite, y vers le bas ; nord en haut par défaut
    const arrondi = v => ({ x: Math.round(v.x * 100) / 100 + 0, y: Math.round(v.y * 100) / 100 + 0 })
    expect(arrondi(vecteur(0, 0))).toEqual({ x: 0, y: -1 })
    expect(arrondi(vecteur(90, 0))).toEqual({ x: 1, y: 0 })
    expect(arrondi(vecteur(0, 90))).toEqual({ x: 1, y: 0 })
  })

  it('propose huit directions', () => {
    expect(DIRECTIONS.map(d => d.cap)).toEqual([0, 45, 90, 135, 180, 225, 270, 315])
  })
})
