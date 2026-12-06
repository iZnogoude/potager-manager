import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { db, getSetting, setSetting, seedDefaultData } from './db/database'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [page, setPage] = useState('canvas') // canvas | arrosage | admin
  const [wizardDone, setWizardDone] = useState(null) // null = loading
  const [terrain, setTerrain]  = useState(null)
  const [selectedObj, setSelectedObj] = useState(null) // { type, id }
  const [filterVisible, setFilterVisible] = useState({
    planches: true, arbres: true, cuves: true,
    poulailler: true, niveaux: true, autres: true
  })

  // Canvas transform state
  // Canvas transform — sert uniquement pour affichage % toolbar
  // La vraie navigation est en refs dans GardenCanvas
  const [transform, setTransform] = useState({ x: 60, y: 60, scale: 0.5 })

  // Data lists (live)
  const [niveaux,    setNiveaux]    = useState([])
  const [planches,   setPlanches]   = useState([])
  const [arbres,     setArbres]     = useState([])
  const [cuves,      setCuves]      = useState([])
  const [connexions, setConnexions] = useState([])
  const [poulailler, setPoulailler] = useState(null)

  useEffect(() => {
    async function init() {
      await seedDefaultData()
      const done = await getSetting('wizardDone')
      setWizardDone(!!done)
      if (done) await reloadTerrain()
    }
    init()
  }, [])

  async function reloadTerrain() {
    const t = await getSetting('terrain')
    setTerrain(t)
    const niv = await db.niveaux.toArray()
    setNiveaux(niv)
    const pl = await db.planches.toArray()
    setPlanches(pl)
    const ar = await db.arbres.toArray()
    setArbres(ar)
    const cu = await db.cuves.toArray()
    setCuves(cu)
    setConnexions(await db.connexions.toArray())
    const poul = await db.poulailler.toArray()
    setPoulailler(poul[0] || null)
  }

  async function completeWizard(data) {
    await setSetting('terrain', data.terrain)
    // Niveaux
    await db.niveaux.clear()
    const niveauIds = []
    for (const n of data.niveaux) {
      niveauIds.push(await db.niveaux.add(n))
    }
    // Cuves : le niveau choisi dans l'assistant est un rang ; on le relie à l'identifiant
    // que la base vient d'attribuer, sinon la cuve perdrait son niveau (cf. CDC D2)
    await db.cuves.clear()
    await db.connexions.clear()
    for (const { niveauIdx, ...c } of data.cuves) {
      await db.cuves.add({ ...c, niveauId: niveauIds[niveauIdx] ?? null })
    }
    // Poulailler optionnel
    await db.poulailler.clear()
    if (data.poulailler) {
      await db.poulailler.add(data.poulailler)
    }
    await setSetting('wizardDone', true)
    await reloadTerrain()
    setWizardDone(true)
  }

  async function resetWizard() {
    await setSetting('wizardDone', false)
    setWizardDone(false)
  }

  const selectObject = useCallback((type, id) => {
    setSelectedObj(prev =>
      prev?.type === type && prev?.id === id ? null : { type, id }
    )
  }, [])

  const toggleFilter = useCallback((key) => {
    setFilterVisible(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  return (
    <AppContext.Provider value={{
      page, setPage,
      wizardDone, completeWizard, resetWizard,
      terrain, setTerrain,
      niveaux, planches, arbres, cuves, poulailler, connexions,
      reloadTerrain,
      selectedObj, selectObject,
      filterVisible, toggleFilter,
      transform, setTransform,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be inside AppProvider')
  return ctx
}
