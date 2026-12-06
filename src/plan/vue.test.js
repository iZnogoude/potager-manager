import { describe, it, expect } from 'vitest'
import {
  cadrerTerrain, centreDeLaVue, positionAuCentre, positionnerNiveaux, completerNiveaux, ECHELLE_MIN, ECHELLE_MAX,
} from './vue'

const taille = { width: 1000, height: 600 }

describe('cadrerTerrain', () => {
  it('fait tenir tout le terrain dans la vue, centré', () => {
    const terrain = { longueur: 20, largeur: 10 } // 2000 × 1000 cm
    const v = cadrerTerrain(terrain, taille, 50)
    // contrainte : largeur (900/2000 = 0.45) ou hauteur (500/1000 = 0.5) → 0.45
    expect(v.scale).toBeCloseTo(0.45)
    expect(v.tx).toBeCloseTo(50)
    expect(v.ty).toBeCloseTo((600 - 1000 * 0.45) / 2)
    // les quatre coins sont dans la vue
    for (const [x, y] of [[0, 0], [2000, 0], [0, 1000], [2000, 1000]]) {
      const px = v.tx + x * v.scale, py = v.ty + y * v.scale
      expect(px).toBeGreaterThanOrEqual(0); expect(px).toBeLessThanOrEqual(taille.width)
      expect(py).toBeGreaterThanOrEqual(0); expect(py).toBeLessThanOrEqual(taille.height)
    }
  })

  it('accepte des dimensions saisies sous forme de texte', () => {
    const v = cadrerTerrain({ longueur: '20', largeur: '10' }, taille, 50)
    expect(v.scale).toBeCloseTo(0.45)
  })

  it("borne l'échelle pour un très petit ou très grand terrain", () => {
    expect(cadrerTerrain({ longueur: 0.01, largeur: 0.01 }, taille).scale).toBe(ECHELLE_MAX)
    expect(cadrerTerrain({ longueur: 50000, largeur: 50000 }, taille).scale).toBe(ECHELLE_MIN)
  })

  it('retombe sur une vue par défaut sans terrain ou sans dimensions valides', () => {
    for (const t of [null, {}, { longueur: 'x', largeur: 10 }, { longueur: 0, largeur: 10 }]) {
      const v = cadrerTerrain(t, taille)
      expect(Number.isFinite(v.scale) && Number.isFinite(v.tx) && Number.isFinite(v.ty)).toBe(true)
    }
  })
})

describe('centreDeLaVue', () => {
  it('donne le point du terrain affiché au centre (Y vers le haut)', () => {
    const terrain = { longueur: 20, largeur: 10 }
    const v = cadrerTerrain(terrain, taille, 50)
    const c = centreDeLaVue(v, taille, terrain)
    expect(c.x).toBeCloseTo(1000) // milieu du terrain
    expect(c.y).toBeCloseTo(500)
  })

  it('suit le déplacement et le zoom de la vue', () => {
    const terrain = { longueur: 20, largeur: 10 }
    // échelle 1, terrain décalé de 100 px à droite et 0 en haut
    const c = centreDeLaVue({ tx: 100, ty: 0, scale: 1 }, { width: 400, height: 200 }, terrain)
    expect(c.x).toBeCloseTo(100)         // (200 - 100) / 1
    expect(c.y).toBeCloseTo(1000 - 100)  // terrainH - (100 - 0) / 1
  })
})

describe('positionAuCentre', () => {
  it("place le coin bas-gauche d'un objet pour que son centre soit au centre", () => {
    expect(positionAuCentre({ x: 1000, y: 500 }, 120, 300)).toEqual({ x: 940, y: 350 })
  })
  it('arrondit au centimètre', () => {
    expect(positionAuCentre({ x: 100.4, y: 50.6 }, 11, 11)).toEqual({ x: 95, y: 45 })
  })
})

describe('positionnerNiveaux', () => {
  const terrain = { longueur: 20, largeur: 12 } // 2000 × 1200 cm

  it("empile les niveaux en bandes, le plus bas en bas, sur toute la largeur", () => {
    const res = positionnerNiveaux([
      { id: 1, nom: 'Haut', altitudeCm: 100 },
      { id: 2, nom: 'Bas', altitudeCm: 0 },
    ], terrain)
    const bas = res.find(r => r.id === 2), haut = res.find(r => r.id === 1)
    expect(bas).toEqual({ id: 2, x: 0, y: 0, w: 2000, h: 600 })
    expect(haut).toEqual({ id: 1, x: 0, y: 600, w: 2000, h: 600 })
  })

  it('ne touche pas aux niveaux déjà positionnés', () => {
    const res = positionnerNiveaux([
      { id: 1, nom: 'A', altitudeCm: 0, x: 10, y: 10, w: 100, h: 100 },
      { id: 2, nom: 'B', altitudeCm: 50 },
    ], terrain)
    expect(res.map(r => r.id)).toEqual([2])
  })

  it('renvoie une liste vide quand tout est déjà positionné ou sans niveau', () => {
    expect(positionnerNiveaux([], terrain)).toEqual([])
    expect(positionnerNiveaux([{ id: 1, x: 0, y: 0, w: 1, h: 1 }], terrain)).toEqual([])
  })

  it('un seul niveau couvre tout le terrain', () => {
    expect(positionnerNiveaux([{ id: 7, altitudeCm: 0 }], terrain))
      .toEqual([{ id: 7, x: 0, y: 0, w: 2000, h: 1200 }])
  })

})

describe('completerNiveaux', () => {
  const terrain = { longueur: 20, largeur: 12 }
  it("complète les niveaux de l'assistant (sans id), dans le même ordre", () => {
    const res = completerNiveaux([{ nom: 'A', altitudeCm: 50 }, { nom: 'B', altitudeCm: 0 }], terrain)
    expect(res[0]).toEqual({ nom: 'A', altitudeCm: 50, x: 0, y: 600, w: 2000, h: 600 })
    expect(res[1]).toEqual({ nom: 'B', altitudeCm: 0, x: 0, y: 0, w: 2000, h: 600 })
  })
  it('garde tel quel un niveau déjà positionné', () => {
    const n = { nom: 'A', altitudeCm: 0, x: 5, y: 5, w: 10, h: 10 }
    expect(completerNiveaux([n], terrain)).toEqual([n])
  })
})
