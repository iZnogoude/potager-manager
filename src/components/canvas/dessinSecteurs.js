// Dessin des secteurs sur le plan (F2.6). Coordonnées canvas-terrain : y vers le bas.
import { TYPES_SECTEUR, RAYON_DEFAUT_M, nomSecteur, vecteur } from '../../zones'

function fleche(ctx, de, vers, tete) {
  const a = Math.atan2(vers.y - de.y, vers.x - de.x)
  ctx.beginPath(); ctx.moveTo(de.x, de.y); ctx.lineTo(vers.x, vers.y); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(vers.x, vers.y)
  ctx.lineTo(vers.x - tete * Math.cos(a - 0.45), vers.y - tete * Math.sin(a - 0.45))
  ctx.lineTo(vers.x - tete * Math.cos(a + 0.45), vers.y - tete * Math.sin(a + 0.45))
  ctx.closePath(); ctx.fill()
}

export function dessinerSecteurs(ctx, { secteurs, terrain, terrainH, scale, selectedObj }) {
  const nord = terrain?.nord || 0
  // Dans l'hémisphère sud, le soleil passe par le nord
  const hemisphereSud = Number(terrain?.gps?.lat) < 0
  for (const s of secteurs ?? []) {
    if (s.x === undefined || s.y === undefined) continue
    const r = (s.rayonM ?? RAYON_DEFAUT_M) * 100
    const cx = s.x, cy = terrainH - s.y
    const sel = selectedObj?.type === 'secteur' && selectedObj.id === s.id
    const couleur = sel ? '#ffffff' : TYPES_SECTEUR.find(t => t.cle === s.type)?.couleur ?? '#ffffff'
    ctx.strokeStyle = couleur
    ctx.fillStyle = couleur
    ctx.lineWidth = (sel ? 3 : 2) / scale
    const point = cap => {
      const v = vecteur(cap, nord)
      return { x: cx + v.x * r, y: cy + v.y * r }
    }

    // Contour en pointillé : zone d'action du secteur (et prise pour le déplacer)
    ctx.setLineDash([6 / scale, 6 / scale])
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])

    if (s.type === 'vent' && s.direction !== undefined && s.direction !== null) {
      fleche(ctx, point(s.direction), point(s.direction + 180), 14 / scale)
    }
    if (s.type === 'ruissellement' && s.direction !== undefined && s.direction !== null) {
      fleche(ctx, point(s.direction + 180), point(s.direction), 14 / scale)
    }
    if (s.type === 'soleil' && Number.isFinite(s.lever) && Number.isFinite(s.coucher)) {
      const angle = cap => (cap + nord - 90) * Math.PI / 180
      ctx.lineWidth = 4 / scale
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.75, angle(s.lever), angle(s.coucher), hemisphereSud); ctx.stroke()
      for (const cap of [s.lever, s.coucher]) {
        const v = vecteur(cap, nord)
        ctx.beginPath(); ctx.arc(cx + v.x * r * 0.75, cy + v.y * r * 0.75, 5 / scale, 0, Math.PI * 2); ctx.fill()
      }
    }
    ctx.font = `${10 / scale}px Inter`
    ctx.textAlign = 'center'
    ctx.fillText(nomSecteur(s), cx, cy - r - 5 / scale)
    ctx.textAlign = 'left'
  }
}
