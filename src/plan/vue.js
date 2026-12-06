// Calculs purs de la vue du plan (cadrage, centre, position des niveaux).
// Repère : terrain en cm, origine en bas à gauche, Y vers le haut. Le canevas dessine avec
// l'axe Y vers le bas : y_canevas = hauteurTerrain − y_terrain.

export const ECHELLE_MIN = 0.02
export const ECHELLE_MAX = 20
const VUE_PAR_DEFAUT = { tx: 60, ty: 60, scale: 0.5 }

const borner = (v) => Math.min(Math.max(v, ECHELLE_MIN), ECHELLE_MAX)

// Dimensions du terrain en cm, ou null si l'une des deux n'est pas un nombre positif.
export function dimensionsTerrainCm(terrain) {
  const l = Number(terrain?.longueur), w = Number(terrain?.largeur)
  if (!(l > 0) || !(w > 0)) return null
  return { largeurCm: l * 100, hauteurCm: w * 100 }
}

// Échelle et translation pour que tout le terrain soit visible, centré dans la vue.
export function cadrerTerrain(terrain, { width, height }, marge = 40) {
  const dim = dimensionsTerrainCm(terrain)
  if (!dim || !(width > 0) || !(height > 0)) return { ...VUE_PAR_DEFAUT }
  const utileL = Math.max(width - 2 * marge, 1), utileH = Math.max(height - 2 * marge, 1)
  const scale = borner(Math.min(utileL / dim.largeurCm, utileH / dim.hauteurCm))
  return {
    scale,
    tx: (width - dim.largeurCm * scale) / 2,
    ty: (height - dim.hauteurCm * scale) / 2,
  }
}

// Point du terrain (cm, Y vers le haut) affiché au centre de la vue.
export function centreDeLaVue({ tx, ty, scale }, { width, height }, terrain) {
  const hauteurCm = (dimensionsTerrainCm(terrain)?.hauteurCm) ?? 10000
  return {
    x: (width / 2 - tx) / scale,
    y: hauteurCm - (height / 2 - ty) / scale,
  }
}

// Coin bas-gauche d'un objet de largeur × hauteur dont le centre tombe sur `centre`.
export function positionAuCentre(centre, largeur, hauteur) {
  return { x: Math.round(centre.x - largeur / 2), y: Math.round(centre.y - hauteur / 2) }
}

const aPosition = (n) => Number.isFinite(n.x) && Number.isFinite(n.y)

// Positions des niveaux qui n'en ont pas : bandes horizontales sur toute la largeur du
// terrain, du niveau le plus bas (en bas du plan) au plus haut. Renvoie [{ id, x, y, w, h }].
export function positionnerNiveaux(niveaux, terrain) {
  const dim = dimensionsTerrainCm(terrain)
  if (!dim || !niveaux?.length || niveaux.every(aPosition)) return []
  const ordre = niveaux
    .map((n, index) => ({ n, index }))
    .sort((a, b) => (Number(a.n.altitudeCm) || 0) - (Number(b.n.altitudeCm) || 0) || a.index - b.index)
  const h = dim.hauteurCm / niveaux.length
  const res = []
  ordre.forEach(({ n }, rang) => {
    if (aPosition(n)) return
    res.push({ id: n.id, x: 0, y: Math.round(rang * h), w: dim.largeurCm, h: Math.round(h) })
  })
  return res
}

// Même calcul pour une liste sans identifiants (assistant) : renvoie les niveaux complétés,
// dans le même ordre.
export function completerNiveaux(niveaux, terrain) {
  const ajouts = new Map()
  const dim = dimensionsTerrainCm(terrain)
  if (!dim) return niveaux
  const marques = niveaux.map((n, i) => ({ ...n, id: n.id ?? `#${i}` }))
  positionnerNiveaux(marques, terrain).forEach(p => ajouts.set(p.id, p))
  return niveaux.map((n, i) => {
    const p = ajouts.get(n.id ?? `#${i}`)
    return p ? { ...n, x: p.x, y: p.y, w: p.w, h: p.h } : n
  })
}
