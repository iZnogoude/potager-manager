import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { db, getSetting, setSetting, seedDefaultData } from './db/database'
import { synchroniserCatalogue } from './catalogue/catalogue'
import { synchroniserAssociations } from './catalogue/associations'
import { synchroniserRavageurs } from './catalogue/ravageurs'
import { completerNiveaux, positionnerNiveaux } from './plan/vue'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  // canvas | jardin | arrosage | admin… Sur un petit écran (téléphone), l'application s'ouvre
  // sur « Au jardin » : le plan complet n'y est pas pratique (CDC F2.4, D11).
  const [page, setPage] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches ? 'jardin' : 'canvas'
  ))
  const [wizardDone, setWizardDone] = useState(null) // null = loading
  const [terrain, setTerrain]  = useState(null)
  const [selectedObj, setSelectedObj] = useState(null) // { type, id }
  const [filterVisible, setFilterVisible] = useState({
    planches: true, arbres: true, cuves: true,
    poulailler: true, niveaux: true, secteurs: true, autres: true,
    ombres: false, // calcul des ombres portées (F2.2) : affiché à la demande
  })
  // Instant des ombres portées sur le plan (non enregistré : maintenant à chaque ouverture)
  const [momentOmbres, setMomentOmbres] = useState(() => new Date())

  // Vue du plan : { x, y, scale }, ou null tant que le plan n'a pas été cadré sur le terrain.
  // Le geste en cours vit en refs dans GardenCanvas ; cette valeur est la seule source du zoom
  // affiché (barre d'outils et barre d'état) et celle que retrouve le plan en revenant sur la page.
  const [transform, setTransform] = useState(null)
  // Commandes de la vue (recentrer, zoom, centre), déposées par GardenCanvas quand il est affiché
  const vueRef = useRef(null)

  // Data lists (live)
  const [niveaux,    setNiveaux]    = useState([])
  const [planches,   setPlanches]   = useState([])
  const [arbres,     setArbres]     = useState([])
  const [cuves,      setCuves]      = useState([])
  const [connexions, setConnexions] = useState([])
  const [poulailler, setPoulailler] = useState(null)
  const [secteurs,   setSecteurs]   = useState([])

  useEffect(() => {
    async function init() {
      await seedDefaultData()
      await synchroniserCatalogue(db)
      await synchroniserAssociations(db)
      await synchroniserRavageurs(db)
      const done = await getSetting('wizardDone')
      setWizardDone(!!done)
      if (done) await reloadTerrain()
    }
    init()
  }, [])

  async function reloadTerrain() {
    const t = await getSetting('terrain')
    setTerrain(t)
    let niv = await db.niveaux.toArray()
    // Niveaux créés avant la correction de D6 : sans position, ils n'apparaissaient pas sur le plan
    const manquants = positionnerNiveaux(niv, t)
    if (manquants.length) {
      for (const { id, ...pos } of manquants) await db.niveaux.update(id, pos)
      niv = await db.niveaux.toArray()
    }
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
    setSecteurs(await db.secteurs.toArray())
  }

  async function completeWizard(data) {
    await setSetting('terrain', data.terrain)
    // Niveaux
    await db.niveaux.clear()
    const niveauIds = []
    for (const n of completerNiveaux(data.niveaux, data.terrain)) {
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
    // L'assistant de départ est la première étape du parcours de création (F1.12)
    setPage('creation')
    setWizardDone(true)
  }

  // Après un import : tout relire depuis la base (le fichier peut ne pas avoir fini
  // l'assistant) et recadrer le plan sur le terrain importé
  async function rechargerDonnees() {
    await synchroniserCatalogue(db) // un fichier importé peut ne pas contenir tout le catalogue
    await synchroniserAssociations(db)
    await synchroniserRavageurs(db)
    const done = await getSetting('wizardDone')
    setSelectedObj(null)
    setTransform(null)
    if (done) await reloadTerrain()
    setWizardDone(!!done)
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
      niveaux, planches, arbres, cuves, poulailler, connexions, secteurs,
      reloadTerrain, rechargerDonnees,
      selectedObj, selectObject,
      filterVisible, toggleFilter,
      momentOmbres, setMomentOmbres,
      transform, setTransform, vueRef,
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
