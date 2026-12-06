import React, { useState } from 'react'
import { useApp } from '../../AppContext'
import {
  Sprout, Map, Droplets, Settings, ZoomIn, ZoomOut,
  Maximize2, Eye, EyeOff, Plus, Layers, Trees, Pipette,
  LayoutGrid, Bird, Waves, Filter, ChevronDown
} from 'lucide-react'
import { db } from '../../db/database'

export default function Toolbar() {
  const {
    page, setPage,
    transform, setTransform,
    filterVisible, toggleFilter,
    reloadTerrain,
  } = useApp()

  const [showFilters, setShowFilters] = useState(false)
  const [showAdd, setShowAdd] = useState(false)

  function resetView() {
    setTransform({ x: 40, y: 40, scale: 1 })
  }

  function zoom(factor) {
    setTransform(prev => ({
      ...prev,
      scale: Math.min(Math.max(prev.scale * factor, 0.05), 10)
    }))
  }

  async function addPlanche() {
    await db.planches.add({
      nom: 'Planche', largeurCm: 120, longueurCm: 300,
      x: 50, y: 50, connexion: 'nonconn'
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  async function addArbre() {
    await db.arbres.add({
      essence: 'Chêne', hauteurCm: 800, rayonCouronneM: 3,
      x: 200, y: 200
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  async function addNiveau() {
    await db.niveaux.add({
      nom: 'Nouveau niveau', altitudeCm: 0,
      x: 100, y: 100, w: 500, h: 300
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  const FILTERS = [
    { key: 'planches',   label: 'Planches',    icon: LayoutGrid },
    { key: 'arbres',     label: 'Arbres',       icon: Trees },
    { key: 'cuves',      label: 'Cuves',        icon: Waves },
    { key: 'poulailler', label: 'Poulailler',   icon: Bird },
    { key: 'niveaux',    label: 'Niveaux',      icon: Layers },
  ]

  return (
    <div className="toolbar">
      {/* ── Logo + nav pages ── */}
      <div className="toolbar-brand">
        <Sprout size={22} className="brand-icon" />
        <span className="brand-name">Potager</span>
      </div>

      <div className="toolbar-nav">
        <button
          className={`nav-btn ${page === 'canvas' ? 'active' : ''}`}
          onClick={() => setPage('canvas')}
          title="Plan"
        >
          <Map size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'arrosage' ? 'active' : ''}`}
          onClick={() => setPage('arrosage')}
          title="Arrosage"
        >
          <Droplets size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'admin' ? 'active' : ''}`}
          onClick={() => setPage('admin')}
          title="Administration"
        >
          <Settings size={18} />
        </button>
      </div>

      <div className="toolbar-sep" />

      {/* ── Outils canvas (seulement sur page canvas) ── */}
      {page === 'canvas' && (
        <>
          {/* Ajouter */}
          <div className="toolbar-group relative">
            <button
              className={`tool-btn ${showAdd ? 'active' : ''}`}
              onClick={() => { setShowAdd(p => !p); setShowFilters(false) }}
              title="Ajouter un objet"
            >
              <Plus size={18} />
            </button>
            {showAdd && (
              <div className="toolbar-dropdown">
                <button onClick={addPlanche}><LayoutGrid size={14}/> Planche</button>
                <button onClick={addArbre}><Trees size={14}/> Arbre</button>
                <button onClick={addNiveau}><Layers size={14}/> Niveau</button>
              </div>
            )}
          </div>

          {/* Filtres affichage */}
          <div className="toolbar-group relative">
            <button
              className={`tool-btn ${showFilters ? 'active' : ''}`}
              onClick={() => { setShowFilters(p => !p); setShowAdd(false) }}
              title="Filtres d'affichage"
            >
              <Filter size={18} />
            </button>
            {showFilters && (
              <div className="toolbar-dropdown filter-dropdown">
                {FILTERS.map(f => {
                  const Icon = f.icon
                  const on = filterVisible[f.key]
                  return (
                    <button
                      key={f.key}
                      onClick={() => toggleFilter(f.key)}
                      className={on ? 'filter-on' : 'filter-off'}
                    >
                      <Icon size={14}/>
                      {f.label}
                      {on ? <Eye size={12}/> : <EyeOff size={12}/>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="toolbar-sep" />

          {/* Zoom */}
          <button className="tool-btn" onClick={() => zoom(1.2)} title="Zoom +"><ZoomIn size={18}/></button>
          <button className="tool-btn" onClick={() => zoom(0.8)} title="Zoom -"><ZoomOut size={18}/></button>
          <button className="tool-btn" onClick={resetView} title="Reset vue (Ctrl+0)"><Maximize2 size={16}/></button>
        </>
      )}

      <div className="toolbar-spacer" />

      {/* ── Zoom display ── */}
      {page === 'canvas' && (
        <div className="zoom-display">{Math.round(transform.scale * 100)}%</div>
      )}
    </div>
  )
}
