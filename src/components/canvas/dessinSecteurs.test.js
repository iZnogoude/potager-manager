// Secteur « course du soleil » : l'arc passe par le sud dans l'hémisphère nord, par le nord
// dans l'hémisphère sud. La position du terrain est enregistrée en `terrain.lat`.
import { describe, it, expect } from 'vitest'
import { dessinerSecteurs } from './dessinSecteurs'

// Contexte de dessin qui note les arcs tracés
function contexte() {
  const arcs = []
  const ctx = new Proxy({}, {
    get: (_, nom) => (nom === 'arc' ? (...args) => arcs.push(args) : () => {}),
    set: () => true,
  })
  return { ctx, arcs }
}

const soleil = { id: 1, type: 'soleil', x: 500, y: 500, rayonM: 2, lever: 90, coucher: 270 }

// Sens de l'arc de la course (5e argument d'arc : true = sens inverse des aiguilles d'une montre)
function sensDeLaCourse(terrain) {
  const { ctx, arcs } = contexte()
  dessinerSecteurs(ctx, { secteurs: [soleil], terrain, terrainH: 1000, scale: 1, selectedObj: null })
  const course = arcs.find(a => a[2] === 150) // rayon 2 m × 0,75
  return course[5]
}

describe('course du soleil sur le plan', () => {
  it('hémisphère nord : arc dans le sens des aiguilles d’une montre (par le sud)', () => {
    expect(sensDeLaCourse({ nord: 0, lat: 45, lon: 0 })).toBe(false)
  })

  it('hémisphère sud : arc dans l’autre sens (par le nord)', () => {
    expect(sensDeLaCourse({ nord: 0, lat: -34, lon: 18 })).toBe(true)
  })
})
