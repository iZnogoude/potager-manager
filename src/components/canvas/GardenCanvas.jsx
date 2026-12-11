import { useRef, useEffect, useCallback, useState } from 'react'
import { useApp } from '../../AppContext'
import { db } from '../../db/database'
import { cadrerTerrain, centreDeLaVue, ECHELLE_MIN, ECHELLE_MAX } from '../../plan/vue'
import { RAYON_DEFAUT_M } from '../../zones'
import { dessinerSecteurs } from './dessinSecteurs'
import { ombresPortees } from '../../ombres'
import ReglageOmbres from './ReglageOmbres'

// ─── Couleurs ─────────────────────────────────────────────────────────────────
const C = {
  niveau:     { fill: 'rgba(74,107,58,0.18)',  stroke: '#4a6b3a', text: '#8fba6a' },
  planche:    { fill: 'rgba(139,101,54,0.35)', stroke: '#8b6536', text: '#d4a96a' },
  arbre:      { fill: 'rgba(34,139,34,0.25)',  stroke: '#228b22', text: '#90ee90' },
  cuve:       { fill: 'rgba(30,144,255,0.25)', stroke: '#1e90ff', text: '#87ceeb' },
  poulailler: { fill: 'rgba(210,180,140,0.3)', stroke: '#c8a96e', text: '#deb887' },
}
const BADGE = { cuve:'#06b6d4', connecte:'#3b82f6', autonome:'#22c55e', partiel:'#eab308', nonconn:'#ef4444' }

const LISTES = { cuve: 'cuves', planche: 'planches', arbre: 'arbres', niveau: 'niveaux', secteur: 'secteurs' }

const suffixeZone = o => (Number.isInteger(o.zone) ? ` · Z${o.zone}` : '')

// Données du plan avec la position de l'objet en cours de déplacement
function avecDeplacement(donnees, deplacement) {
  if (!deplacement) return donnees
  const { type, id, pos } = deplacement
  if (type === 'poulailler') return { ...donnees, poulailler: { ...donnees.poulailler, ...pos } }
  const liste = LISTES[type]
  return { ...donnees, [liste]: donnees[liste].map(o => (o.id === id ? { ...o, ...pos } : o)) }
}

export default function GardenCanvas() {
  const canvasRef    = useRef(null)
  const containerRef = useRef(null)

  // ── Transform 100% en ref — jamais dans le state React ──────────────────────
  // tx,ty = translation pixels ; scale = facteur zoom
  // Origine terrain = bas-gauche du rectangle terrain
  // Y canvas = inversé : y_terrain=0 est en bas, y_terrain croît vers le haut
  const tr = useRef({ tx: 60, ty: 60, scale: 0.5 })
  // true tant que l'utilisateur n'a pas déplacé ni zoomé la vue : elle reste alors cadrée sur
  // le terrain, même quand la taille du canevas change (mise en page, fenêtre redimensionnée)
  const vueAuto = useRef(true)

  // ── État navigation (refs, pas de state) ─────────────────────────────────────
  const isPanning  = useRef(false)
  const lastMouse  = useRef({ x: 0, y: 0 })
  const isDraggingObj = useRef(false)
  const dragObj    = useRef(null)   // { type, id, startMx, startMy, objX, objY }

  // ── Affichage status bar (seul vrai state React du canvas) ───────────────────
  const [status, setStatus] = useState({ x: 0, y: 0 })

  const {
    terrain, niveaux, planches, arbres, cuves, poulailler, secteurs,
    selectedObj, selectObject, filterVisible, reloadTerrain, momentOmbres,
    transform, setTransform, vueRef,  // le zoom affiché vient du contexte : une seule valeur
  } = useApp()

  // Refs pour les données — évite les closures périmées dans les handlers
  const dataRef = useRef({})
  // Objet en cours de déplacement : sa nouvelle position prime sur les données React, qui
  // gardent l'ancienne jusqu'au rechargement. Sans cela, chaque réaffichage pendant le geste
  // ou le rechargement redessinait l'objet à son ancienne place (clignotement).
  const deplacement = useRef(null)
  dataRef.current = avecDeplacement(
    { terrain, niveaux, planches, arbres, cuves, poulailler, secteurs, selectedObj, filterVisible, momentOmbres },
    deplacement.current,
  )

  // ─── Conversion coordonnées ───────────────────────────────────────────────────
  // canvas pixel → coordonnées terrain (cm, Y vers le haut, origine bas-gauche)
  function pxToTerrain(clientX, clientY) {
    const rect = canvasRef.current.getBoundingClientRect()
    const { tx, ty, scale } = tr.current
    const cx = clientX - rect.left
    const cy = clientY - rect.top
    const terrainH = (dataRef.current.terrain?.largeur || 100) * 100
    // x_terrain = (cx - tx) / scale
    // y_terrain = terrainH - (cy - ty) / scale   (axe Y inversé)
    return {
      x: (cx - tx) / scale,
      y: terrainH - (cy - ty) / scale,
    }
  }

  // terrain cm → canvas pixel
  function terrainToPx(x, y) {
    const { tx, ty, scale } = tr.current
    const terrainH = (dataRef.current.terrain?.largeur || 100) * 100
    return {
      cx: tx + x * scale,
      cy: ty + (terrainH - y) * scale,
    }
  }

  // ─── Dessin ──────────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || canvas.width === 0 || canvas.height === 0) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    const { tx, ty, scale } = tr.current
    const { terrain, niveaux, planches, arbres, cuves, poulailler, secteurs, selectedObj, filterVisible, momentOmbres } = dataRef.current
    const terrainH = (terrain?.largeur || 100) * 100
    const terrainW = (terrain?.longueur || 100) * 100

    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#111614'
    ctx.fillRect(0, 0, W, H)

    ctx.save()
    ctx.translate(tx, ty)
    ctx.scale(scale, scale)

    // ── L'axe Y canvas = Y terrain inversé
    // On travaille toujours en coordonnées canvas-terrain :
    // cx = x_terrain,  cy = terrainH - y_terrain
    // Donc l'origine terrain (0,0) est à cy = terrainH (bas du rectangle)

    // ── Grille ────────────────────────────────────────────────────────────────
    const step = 100 // 1 mètre = 100 cm
    const x0 = Math.floor(-tx / scale / step) * step
    const y0 = Math.floor(-ty / scale / step) * step
    const x1 = x0 + W / scale + step * 2
    const y1 = y0 + H / scale + step * 2
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 1 / scale
    for (let x = x0; x < x1; x += step) {
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke()
    }
    for (let y = y0; y < y1; y += step) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke()
    }

    // ── Délimitation terrain ──────────────────────────────────────────────────
    // Rect de (0, 0) à (terrainW, terrainH) en coordonnées canvas-terrain
    // L'origine terrain (bas-gauche) = point canvas (0, terrainH)
    ctx.strokeStyle = '#4a6b3a'
    ctx.lineWidth = 2 / scale
    ctx.setLineDash([8 / scale, 4 / scale])
    ctx.strokeRect(0, 0, terrainW, terrainH)
    ctx.setLineDash([])
    ctx.fillStyle = '#8fba6a'
    ctx.font = `${12 / scale}px Inter, sans-serif`
    ctx.fillText(`${terrain?.nom || 'Terrain'} — ${terrain?.longueur || '?'}×${terrain?.largeur || '?'}m`,
      4 / scale, -4 / scale)

    // ── Niveaux ───────────────────────────────────────────────────────────────
    if (filterVisible?.niveaux) {
      niveaux?.forEach(n => {
        if (n.x === undefined || n.y === undefined) return
        // n.x, n.y = coordonnées terrain (Y vers le haut)
        const cy = terrainH - n.y - (n.h || 300)
        const sel = selectedObj?.type === 'niveau' && selectedObj.id === n.id
        ctx.fillStyle = C.niveau.fill
        ctx.fillRect(n.x, cy, n.w || 500, n.h || 300)
        ctx.strokeStyle = sel ? '#fff' : C.niveau.stroke
        ctx.lineWidth = (sel ? 2.5 : 1.5) / scale
        ctx.strokeRect(n.x, cy, n.w || 500, n.h || 300)
        ctx.fillStyle = C.niveau.text
        ctx.font = `bold ${11 / scale}px Inter`
        ctx.fillText(`${n.nom} · ${n.altitudeCm}cm${suffixeZone(n)}`, n.x + 4 / scale, cy + 14 / scale)
      })
    }

    // ── Planches ──────────────────────────────────────────────────────────────
    if (filterVisible?.planches) {
      planches?.forEach(p => {
        if (p.x === undefined || p.y === undefined) return
        const pw = p.largeurCm || 120, ph = p.longueurCm || 300
        const cy = terrainH - p.y - ph
        const sel = selectedObj?.type === 'planche' && selectedObj.id === p.id
        ctx.fillStyle = C.planche.fill
        ctx.fillRect(p.x, cy, pw, ph)
        ctx.strokeStyle = sel ? '#fff' : C.planche.stroke
        ctx.lineWidth = (sel ? 2.5 : 1.5) / scale
        ctx.strokeRect(p.x, cy, pw, ph)
        ctx.fillStyle = C.planche.text
        ctx.font = `${10 / scale}px Inter`
        ctx.fillText((p.nom || 'Planche') + suffixeZone(p), p.x + 4 / scale, cy + 14 / scale)
        // Badge connexion
        const br = 5 / scale
        ctx.fillStyle = BADGE[p.connexion] || BADGE.nonconn
        ctx.beginPath(); ctx.arc(p.x + pw - 8/scale, cy + 8/scale, br, 0, Math.PI*2); ctx.fill()
      })
    }

    // ── Ombres portées (F2.2), sous les arbres ──────────────────────────────────
    if (filterVisible?.ombres && momentOmbres) {
      const { ombres } = ombresPortees({ terrain, arbres, date: momentOmbres })
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'
      for (const o of ombres) {
        // Plan y vers le haut → canevas y vers le bas : l'angle change de signe
        const angle = Math.atan2(-o.direction.y, o.direction.x)
        ctx.beginPath()
        ctx.ellipse(o.centre.x, terrainH - o.centre.y, o.demiLongueur, o.demiLargeur, angle, 0, Math.PI * 2)
        ctx.fill()
        ctx.lineWidth = 4 / scale
        ctx.beginPath()
        ctx.moveTo(o.pied.x, terrainH - o.pied.y)
        ctx.lineTo(o.centre.x, terrainH - o.centre.y)
        ctx.stroke()
      }
    }

    // ── Arbres ────────────────────────────────────────────────────────────────
    if (filterVisible?.arbres) {
      arbres?.forEach(a => {
        if (a.x === undefined || a.y === undefined) return
        const r = (a.rayonCouronneM || 2) * 100
        const cy = terrainH - a.y
        const sel = selectedObj?.type === 'arbre' && selectedObj.id === a.id
        ctx.fillStyle = C.arbre.fill
        ctx.beginPath(); ctx.arc(a.x, cy, r, 0, Math.PI*2); ctx.fill()
        ctx.strokeStyle = sel ? '#fff' : C.arbre.stroke
        ctx.lineWidth = (sel ? 2.5 : 1.5) / scale
        ctx.stroke()
        ctx.fillStyle = '#8b4513'
        ctx.beginPath(); ctx.arc(a.x, cy, 12/scale, 0, Math.PI*2); ctx.fill()
        ctx.fillStyle = C.arbre.text
        ctx.font = `${10/scale}px Inter`
        ctx.textAlign = 'center'
        ctx.fillText((a.essence || 'Arbre') + suffixeZone(a), a.x, cy - r - 6/scale)
        ctx.textAlign = 'left'
      })
    }

    // ── Cuves IBC ─────────────────────────────────────────────────────────────
    if (filterVisible?.cuves) {
      cuves?.forEach(c => {
        if (c.x === undefined || c.y === undefined) return
        const cw = 120, ch = 100
        const cy = terrainH - c.y - ch
        const sel = selectedObj?.type === 'cuve' && selectedObj.id === c.id
        ctx.fillStyle = C.cuve.fill
        ctx.fillRect(c.x, cy, cw, ch)
        ctx.strokeStyle = sel ? '#fff' : C.cuve.stroke
        ctx.lineWidth = (sel ? 2.5 : 1.5) / scale
        ctx.strokeRect(c.x, cy, cw, ch)
        ctx.fillStyle = C.cuve.text
        ctx.font = `${9/scale}px Inter`
        ctx.textAlign = 'center'
        ctx.fillText(`${c.capaciteL || 1000}L`, c.x + cw/2, cy + 13/scale)
        ctx.font = `${16/scale}px sans-serif`
        ctx.fillText('💧', c.x + cw/2, cy + ch/2 + 5/scale)
        ctx.font = `${9/scale}px Inter`
        ctx.fillText((c.nom || 'IBC') + suffixeZone(c), c.x + cw/2, cy + ch - 6/scale)
        ctx.textAlign = 'left'
      })
    }

    // ── Poulailler ────────────────────────────────────────────────────────────
    if (filterVisible?.poulailler && poulailler) {
      const pw2 = Math.sqrt(poulailler.surfaceInterieurM2 || 4) * 100
      const px2 = poulailler.x || 200
      const py2 = poulailler.y || 200
      const cy = terrainH - py2 - pw2
      const sel = selectedObj?.type === 'poulailler'
      ctx.fillStyle = C.poulailler.fill
      ctx.fillRect(px2, cy, pw2, pw2)
      ctx.strokeStyle = sel ? '#fff' : C.poulailler.stroke
      ctx.lineWidth = (sel ? 2.5 : 1.5) / scale
      ctx.strokeRect(px2, cy, pw2, pw2)
      ctx.font = `${16/scale}px sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText('🐔', px2 + pw2/2, cy + pw2/2 + 5/scale)
      if (Number.isInteger(poulailler.zone)) {
        ctx.font = `${10/scale}px Inter`
        ctx.fillStyle = C.poulailler.text
        ctx.fillText(`Z${poulailler.zone}`, px2 + pw2/2, cy + pw2 - 4/scale)
      }
      ctx.textAlign = 'left'
    }

    // ── Secteurs observés (vent, soleil, eau, gel) ────────────────────────────
    if (filterVisible?.secteurs) {
      dessinerSecteurs(ctx, { secteurs, terrain, terrainH, scale, selectedObj })
    }

    // ── Origine (bas-gauche du terrain = point 0,0) ───────────────────────────
    // En coordonnées canvas-terrain, l'origine est à (0, terrainH)
    const ox = 0, oy = terrainH
    const alen = 50 / scale
    ctx.lineWidth = 2.5 / scale
    // Axe X → droite (rouge)
    ctx.strokeStyle = '#ff4444'
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + alen, oy); ctx.stroke()
    ctx.fillStyle = '#ff4444'
    ctx.font = `bold ${11/scale}px Inter`
    ctx.fillText('X', ox + alen + 3/scale, oy + 4/scale)
    // Axe Y → haut (vert) = vers les y négatifs en canvas-terrain
    ctx.strokeStyle = '#44ff44'
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy - alen); ctx.stroke()
    ctx.fillStyle = '#44ff44'
    ctx.fillText('Y', ox + 3/scale, oy - alen - 4/scale)
    // Point origine
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.arc(ox, oy, 4/scale, 0, Math.PI*2); ctx.fill()

    ctx.restore()

    // ── Indicateur Nord (fixe, hors transform) ────────────────────────────────
    drawNorth(ctx, W, terrain?.nord || 0)

  }, []) // draw ne dépend de rien — lit tout depuis les refs

  // ─── Vue : cadrage, zoom, centre ─────────────────────────────────────────────
  const publierVue = useCallback(() => {
    const { tx, ty, scale } = tr.current
    setTransform({ x: tx, y: ty, scale })
  }, [setTransform])

  const recentrer = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || canvas.width === 0) return
    const { tx, ty, scale } = cadrerTerrain(dataRef.current.terrain, { width: canvas.width, height: canvas.height })
    tr.current = { tx, ty, scale }
    vueAuto.current = true
    draw()
    publierVue()
  }, [draw, publierVue])

  const zoomer = useCallback((facteur) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const mx = canvas.width / 2, my = canvas.height / 2
    const ancien = tr.current.scale
    const nouveau = Math.min(Math.max(ancien * facteur, ECHELLE_MIN), ECHELLE_MAX)
    const ratio = nouveau / ancien
    tr.current = { tx: mx - ratio * (mx - tr.current.tx), ty: my - ratio * (my - tr.current.ty), scale: nouveau }
    vueAuto.current = false
    draw()
    publierVue()
  }, [draw, publierVue])

  const centre = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || canvas.width === 0) return null
    return centreDeLaVue(tr.current, { width: canvas.width, height: canvas.height }, dataRef.current.terrain)
  }, [])

  // Cadre le plan une seule fois, dès que la taille du canevas et le terrain sont connus
  const cadrerSiBesoin = useCallback(() => {
    const canvas = canvasRef.current
    if (!vueAuto.current || !canvas || canvas.width === 0 || !dataRef.current.terrain) return
    recentrer()
  }, [recentrer])

  useEffect(() => {
    vueRef.current = { recentrer, zoomer, centre }
    return () => { vueRef.current = null }
  }, [vueRef, recentrer, zoomer, centre])

  // Retour sur la page Plan : on retrouve la vue précédente plutôt que de recadrer
  useEffect(() => {
    if (transform) {
      tr.current = { tx: transform.x, ty: transform.y, scale: transform.scale }
      vueAuto.current = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ─── drawNorth ────────────────────────────────────────────────────────────────
  function drawNorth(ctx, W, angle) {
    const cx = W - 44, cy = 44, r = 18
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle * Math.PI / 180)
    ctx.strokeStyle = '#ff4444'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke()
    ctx.fillStyle = '#ff4444'
    ctx.beginPath(); ctx.moveTo(0,-r); ctx.lineTo(-5,-r+10); ctx.lineTo(5,-r+10); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.moveTo(0,r); ctx.lineTo(-5,r-10); ctx.lineTo(5,r-10); ctx.closePath(); ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#ff4444'; ctx.font = 'bold 10px Inter'
    ctx.textAlign = 'center'; ctx.fillText('N', cx, cy - r - 5); ctx.textAlign = 'left'
  }

  // ─── Resize ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current
    const canvas    = canvasRef.current
    if (!container || !canvas) return
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (container.clientWidth > 0 && container.clientHeight > 0) {
            canvas.width  = container.clientWidth
            canvas.height = container.clientHeight
            cadrerSiBesoin()
            draw()
          }
        })
      })
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [draw, cadrerSiBesoin])

  // Redraw quand les données changent
  useEffect(() => { cadrerSiBesoin(); draw() }, [
    draw, cadrerSiBesoin, terrain, niveaux, planches, arbres, cuves, poulailler, secteurs, selectedObj, filterVisible, momentOmbres
  ])

  // ─── Hit test (coordonnées terrain, Y vers le haut) ───────────────────────────
  function hitTest(xt, yt) {
    const { niveaux, planches, arbres, cuves, poulailler, secteurs, filterVisible } = dataRef.current
    for (const c of (cuves || [])) {
      if (c.x === undefined) continue
      if (xt >= c.x && xt <= c.x + 120 && yt >= c.y && yt <= c.y + 100)
        return { type:'cuve', id:c.id, objX:c.x, objY:c.y }
    }
    for (const p of (planches || [])) {
      if (p.x === undefined) continue
      const pw = p.largeurCm || 120, ph = p.longueurCm || 300
      if (xt >= p.x && xt <= p.x + pw && yt >= p.y && yt <= p.y + ph)
        return { type:'planche', id:p.id, objX:p.x, objY:p.y }
    }
    for (const a of (arbres || [])) {
      if (a.x === undefined) continue
      const r = (a.rayonCouronneM || 2) * 100
      if (Math.hypot(xt - a.x, yt - a.y) <= r)
        return { type:'arbre', id:a.id, objX:a.x, objY:a.y }
    }
    if (poulailler) {
      const pw = Math.sqrt(poulailler.surfaceInterieurM2 || 4) * 100
      const px = poulailler.x || 200, py = poulailler.y || 200
      if (xt >= px && xt <= px + pw && yt >= py && yt <= py + pw)
        return { type:'poulailler', id:poulailler.id, objX:px, objY:py }
    }
    // Les secteurs passent après les objets : leur disque ne doit pas les masquer
    if (filterVisible?.secteurs) {
      for (const s of (secteurs || [])) {
        if (s.x === undefined) continue
        if (Math.hypot(xt - s.x, yt - s.y) <= (s.rayonM ?? RAYON_DEFAUT_M) * 100)
          return { type:'secteur', id:s.id, objX:s.x, objY:s.y }
      }
    }
    for (const n of (niveaux || [])) {
      if (n.x === undefined) continue
      if (xt >= n.x && xt <= n.x + (n.w||500) && yt >= n.y && yt <= n.y + (n.h||300))
        return { type:'niveau', id:n.id, objX:n.x, objY:n.y }
    }
    return null
  }

  // ─── Mouse events — tout en refs, aucun setState pendant le geste ─────────────
  const onMouseDown = useCallback((e) => {
    // Molette enfoncée OU Ctrl+clic gauche = pan
    if (e.button === 1 || (e.button === 0 && e.ctrlKey)) {
      isPanning.current = true
      vueAuto.current = false
      lastMouse.current = { x: e.clientX, y: e.clientY }
      e.preventDefault()
      canvasRef.current.style.cursor = 'grabbing'
      return
    }
    if (e.button !== 0) return

    const { x: xt, y: yt } = pxToTerrain(e.clientX, e.clientY)
    const hit = hitTest(xt, yt)

    if (hit) {
      // Sélection + début de drag potentiel. Un objet déjà sélectionné le reste : on ne
      // sait qu'au relâchement s'il s'agit d'un clic simple (désélection) ou d'un glisser.
      const { selectedObj } = dataRef.current
      const dejaSelectionne = selectedObj?.type === hit.type && selectedObj.id === hit.id
      if (!dejaSelectionne) selectObject(hit.type, hit.id)
      isDraggingObj.current = false
      dragObj.current = {
        ...hit,
        dejaSelectionne,
        startMx: e.clientX, startMy: e.clientY,
        moved: false,
      }
    } else {
      // Clic dans le vide = désélection + pan
      selectObject(null, null)
      isPanning.current = true
      vueAuto.current = false
      lastMouse.current = { x: e.clientX, y: e.clientY }
      canvasRef.current.style.cursor = 'grabbing'
    }
  }, [selectObject])

  const onMouseMove = useCallback((e) => {
    // ── Pan ──────────────────────────────────────────────────────────────────
    if (isPanning.current) {
      const dx = e.clientX - lastMouse.current.x
      const dy = e.clientY - lastMouse.current.y
      lastMouse.current = { x: e.clientX, y: e.clientY }
      tr.current.tx += dx
      tr.current.ty += dy
      draw()
      return
    }

    // ── Drag objet ────────────────────────────────────────────────────────────
    if (dragObj.current) {
      const dx = e.clientX - dragObj.current.startMx
      const dy = e.clientY - dragObj.current.startMy
      if (!dragObj.current.moved && Math.hypot(dx, dy) < 4) return // pas encore un drag
      dragObj.current.moved = true
      isDraggingObj.current = true
      canvasRef.current.style.cursor = 'move'
      const scale = tr.current.scale
      const terrainH = (dataRef.current.terrain?.largeur || 100) * 100
      // Le drag en Y est inversé (Y terrain = haut, Y canvas = bas)
      const nx = dragObj.current.objX + dx / scale
      const ny = dragObj.current.objY - dy / scale   // ← inversion Y ici
      updateObjPositionImmediate(dragObj.current.type, dragObj.current.id, nx, ny)
    }

    // ── Status bar ────────────────────────────────────────────────────────────
    const { x, y } = pxToTerrain(e.clientX, e.clientY)
    setStatus({ x: Math.round(x), y: Math.round(y) })
  }, [draw])

  // Mise à jour position sans passer par reloadTerrain (trop lent pendant le drag)
  function updateObjPositionImmediate(type, id, x, y) {
    const pos = { x: Math.round(x), y: Math.round(y) }
    // Mise à jour locale des refs de données pour le rendu immédiat
    deplacement.current = { type, id, pos }
    dataRef.current = avecDeplacement(dataRef.current, deplacement.current)
    draw()
    // Persistance en base (débounce implicite — le dernier mouseup finira)
    if (type === 'cuve')       db.cuves.update(id, pos)
    else if (type === 'planche')    db.planches.update(id, pos)
    else if (type === 'arbre')      db.arbres.update(id, pos)
    else if (type === 'niveau')     db.niveaux.update(id, pos)
    else if (type === 'secteur')    db.secteurs.update(id, pos)
    else if (type === 'poulailler') db.poulailler.update(id, pos)
  }

  const onMouseUp = useCallback(async (e) => {
    const geste = dragObj.current
    // Clic simple sur un objet déjà sélectionné : désélection (pas à la sortie du canevas)
    if (e.type === 'mouseup' && geste?.dejaSelectionne && !geste.moved) selectObject(geste.type, geste.id)
    const aDeplace = isDraggingObj.current
    // Le geste se termine avant le rechargement : l'objet ne doit plus suivre la souris
    if (isPanning.current) publierVue()
    isPanning.current    = false
    isDraggingObj.current = false
    dragObj.current       = null
    if (canvasRef.current) canvasRef.current.style.cursor = 'crosshair'
    if (aDeplace) {
      const pose = deplacement.current
      // Reload pour synchroniser le state React
      await reloadTerrain()
      if (deplacement.current === pose) deplacement.current = null
    }
  }, [reloadTerrain, publierVue, selectObject])

  const onWheel = useCallback((e) => {
    e.preventDefault()
    const rect = canvasRef.current.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const factor = e.deltaY > 0 ? 0.88 : 1.14
    const oldScale = tr.current.scale
    const newScale = Math.min(Math.max(oldScale * factor, ECHELLE_MIN), ECHELLE_MAX)
    const ratio = newScale / oldScale
    vueAuto.current = false
    tr.current.tx    = mx - ratio * (mx - tr.current.tx)
    tr.current.ty    = my - ratio * (my - tr.current.ty)
    tr.current.scale = newScale
    draw()
    publierVue()
  }, [draw, publierVue])

  // Ctrl+0 = recentrer sur le terrain
  useEffect(() => {
    function onKeyDown(e) {
      if (e.ctrlKey && e.key === '0') {
        e.preventDefault()
        recentrer()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [recentrer])

  return (
    <div ref={containerRef} className="canvas-container">
      <canvas
        ref={canvasRef}
        style={{ cursor: 'crosshair', display: 'block' }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        onWheel={onWheel}
        onContextMenu={e => e.preventDefault()}
      />
      {filterVisible?.ombres && <ReglageOmbres />}
      <div className="canvas-statusbar">
        X: {status.x} cm &nbsp;|&nbsp; Y: {status.y} cm
        &nbsp;|&nbsp; Zoom: {transform ? Math.round(transform.scale * 100) : ''}%
      </div>
    </div>
  )
}
