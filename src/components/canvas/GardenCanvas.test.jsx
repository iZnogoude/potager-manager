// @vitest-environment jsdom
// Gestes sur un objet du plan : sélection (seul un clic simple désélectionne) et
// déplacement sans position fantôme.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, cleanup, fireEvent, act } from '@testing-library/react'
import { useState, useCallback, useRef, useEffect } from 'react'
import GardenCanvas from './GardenCanvas'
import { db } from '../../db/database'
import { doublures } from '../../a11y/axe'

doublures()

let selection
let vue
let dessins = [] // abscisse de la planche à chaque fois qu'elle est dessinée
window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
  get: (_, nom) => (nom === 'fillRect'
    ? (x, y, w, h) => { if (w === 120 && h === 300) dessins.push(x) }
    : () => ({ width: 0 })),
  set: () => true,
})

vi.mock('../../AppContext', () => ({ useApp: () => useAppFactice() }))

const PLANCHE = { id: 1, nom: 'P', x: 0, y: 0, largeurCm: 120, longueurCm: 300 }
// Références stables : de nouveaux tableaux à chaque rendu feraient boucler le plan
const depart = [PLANCHE]
const vide = []
const filtres = { planches: true }

function useAppFactice() {
  const [selectedObj, setSelectedObj] = useState(null)
  const [transform, setTransform] = useState(null)
  const [terrain, setTerrain] = useState({ nom: 'T', longueur: 20, largeur: 10 })
  const [planches, setPlanches] = useState(depart)
  const vueRef = useRef(null)
  const selectObject = useCallback((type, id) => {
    setSelectedObj(prev => (prev?.type === type && prev?.id === id ? null : { type, id }))
  }, [])
  // Comme dans l'application : les listes arrivent l'une après l'autre, le terrain d'abord
  const reloadTerrain = useCallback(async () => {
    setTerrain(t => ({ ...t }))
    await new Promise(r => setTimeout(r, 10))
    setPlanches(await db.planches.toArray())
  }, [])
  useEffect(() => { selection = selectedObj; vue = transform })
  return {
    terrain, planches, niveaux: vide, arbres: vide, cuves: vide, poulailler: null, filterVisible: filtres,
    selectedObj, selectObject, reloadTerrain, transform, setTransform, vueRef,
  }
}

beforeEach(async () => {
  await db.planches.clear()
  await db.planches.add(PLANCHE)
  vue = null
  dessins = []
})
afterEach(cleanup)

// Coordonnées écran d'un point du terrain (cm, haut de 1000), selon la vue publiée par le plan.
const ecran = (x, y) => {
  const v = vue ?? { x: 60, y: 60, scale: 0.5 }
  return { clientX: v.x + x * v.scale, clientY: v.y + (1000 - y) * v.scale, button: 0 }
}
const dedans = () => ecran(60, 150)
// 20 px plus à droite : au-delà du seuil qui distingue un glisser d'un clic
const aDroite = (p, px = 20) => ({ ...p, clientX: p.clientX + px })
const attendre = () => act(() => new Promise(r => setTimeout(r, 40)))

function plan() {
  const { container } = render(<GardenCanvas />)
  return container.querySelector('canvas')
}
const clic = async c => {
  const sur = dedans()
  fireEvent.mouseDown(c, sur)
  fireEvent.mouseUp(c, sur)
  await attendre()
}
const glisser = async c => {
  const sur = dedans()
  fireEvent.mouseDown(c, sur)
  fireEvent.mouseMove(c, aDroite(sur))
  fireEvent.mouseUp(c, aDroite(sur))
  await attendre()
}

describe('sélection sur le plan', () => {
  it('un clic simple sélectionne, un second désélectionne', async () => {
    const c = plan()
    await clic(c)
    expect(selection).toEqual({ type: 'planche', id: 1 })
    await clic(c)
    expect(selection).toBeNull()
  })

  it('un clic-glisser sélectionne l\'objet non sélectionné', async () => {
    const c = plan()
    await glisser(c)
    expect(selection).toEqual({ type: 'planche', id: 1 })
  })

  it('un clic-glisser sur l\'objet déjà sélectionné le laisse sélectionné', async () => {
    const c = plan()
    await clic(c)
    await glisser(c)
    expect(selection).toEqual({ type: 'planche', id: 1 })
  })
})

describe('déplacement sur le plan', () => {
  it('ne redessine jamais l\'objet à son ancienne place, pendant le geste ni après', async () => {
    const c = plan()
    const sur = dedans()
    fireEvent.mouseDown(c, sur)
    dessins = []
    fireEvent.mouseMove(c, aDroite(sur))
    await attendre() // React réaffiche pendant le geste (barre d'état, sélection)
    fireEvent.mouseMove(c, aDroite(sur, 30))
    await attendre()
    fireEvent.mouseUp(c, aDroite(sur, 30))
    await attendre()
    expect(dessins.length).toBeGreaterThan(0)
    expect(dessins.filter(x => x === 0)).toEqual([])
  })

  it('ne suit plus la souris une fois le bouton relâché', async () => {
    const c = plan()
    const sur = dedans()
    fireEvent.mouseDown(c, sur)
    fireEvent.mouseMove(c, aDroite(sur))
    fireEvent.mouseUp(c, aDroite(sur))
    const posee = dessins.at(-1)
    fireEvent.mouseMove(c, aDroite(sur, 80)) // avant la fin du rechargement
    await attendre()
    expect(dessins.at(-1)).toBe(posee)
    expect((await db.planches.get(1)).x).toBe(posee)
  })
})
