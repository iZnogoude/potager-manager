import React, { useState, useEffect, useRef } from 'react'
import { useApp } from '../../AppContext'
import {
  Sprout, Map, Droplets, Settings, ZoomIn, ZoomOut,
  Maximize2, Eye, EyeOff, Plus, Layers, Trees, Pipette,
  LayoutGrid, Bird, Waves, Filter, ChevronDown, CalendarDays, ShoppingBasket, Wind, Bean, Bug, Info, Repeat, Shovel, Thermometer, ListChecks, CloudSun, CloudRain, NotebookPen, Sun, Apple
} from 'lucide-react'
import { db } from '../../db/database'
import { positionAuCentre } from '../../plan/vue'
import { TYPES_SECTEUR, RAYON_DEFAUT_M } from '../../zones'

export default function Toolbar() {
  const {
    page, setPage,
    transform, vueRef,
    filterVisible, toggleFilter,
    reloadTerrain,
  } = useApp()

  const [showFilters, setShowFilters] = useState(false)
  const [showAdd, setShowAdd] = useState(false)

  // Échap ferme le menu ouvert et rend le focus à son bouton (WCAG 2.1.1 / 2.4.3)
  const barreRef = useRef(null)
  useEffect(() => {
    if (!showAdd && !showFilters) return
    function surTouche(e) {
      if (e.key !== 'Escape') return
      const bouton = barreRef.current?.querySelector(showAdd ? '[data-menu="ajout"]' : '[data-menu="filtres"]')
      setShowAdd(false); setShowFilters(false)
      bouton?.focus()
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [showAdd, showFilters])

  const recentrer = () => vueRef.current?.recentrer()
  const zoom = (facteur) => vueRef.current?.zoomer(facteur)

  // Un objet ajouté se pose au centre de la vue (centre du terrain si la vue n'est pas prête)
  function centrePour(largeur, hauteur) {
    const c = vueRef.current?.centre()
    if (!c) return { x: 50, y: 50 }
    return positionAuCentre(c, largeur, hauteur)
  }

  async function addPlanche() {
    const largeurCm = 120, longueurCm = 300
    await db.planches.add({
      nom: 'Planche', largeurCm, longueurCm,
      ...centrePour(largeurCm, longueurCm), connexion: 'nonconn'
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  async function addArbre() {
    const rayonCouronneM = 3
    // x, y = centre de l'arbre
    const c = vueRef.current?.centre()
    await db.arbres.add({
      essence: 'Chêne', hauteurCm: 800, rayonCouronneM,
      ...(c ? { x: Math.round(c.x), y: Math.round(c.y) } : { x: 200, y: 200 })
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  async function addNiveau() {
    const w = 500, h = 300
    await db.niveaux.add({
      nom: 'Nouveau niveau', altitudeCm: 0,
      ...centrePour(w, h), w, h
    })
    await reloadTerrain()
    setShowAdd(false)
  }

  async function addSecteur(type) {
    // x, y = centre du secteur ; direction laissée au jardinier
    const c = vueRef.current?.centre()
    await db.secteurs.add({
      type, rayonM: RAYON_DEFAUT_M,
      ...(c ? { x: Math.round(c.x), y: Math.round(c.y) } : { x: 200, y: 200 })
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
    { key: 'secteurs',   label: 'Secteurs',     icon: Wind },
    { key: 'ombres',     label: 'Ombres portées', icon: Sun },
  ]

  return (
    <div className="toolbar" role="toolbar" aria-label="Barre d'outils" ref={barreRef}>
      {/* ── Logo + nav pages ── */}
      <div className="toolbar-brand">
        <Sprout size={22} className="brand-icon" />
        <span className="brand-name">Potager</span>
      </div>

      <nav className="toolbar-nav" aria-label="Pages">
        <button
          className={`nav-btn ${page === 'canvas' ? 'active' : ''}`}
          onClick={() => setPage('canvas')}
          title="Plan"
          aria-label="Plan"
          aria-current={page === 'canvas' ? 'page' : undefined}
        >
          <Map size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'jardin' ? 'active' : ''}`}
          onClick={() => setPage('jardin')}
          title="Au jardin"
          aria-label="Au jardin"
          aria-current={page === 'jardin' ? 'page' : undefined}
        >
          <NotebookPen size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'creation' ? 'active' : ''}`}
          onClick={() => setPage('creation')}
          title="Créer mon potager"
          aria-label="Créer mon potager"
          aria-current={page === 'creation' ? 'page' : undefined}
        >
          <ListChecks size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'calendrier' ? 'active' : ''}`}
          onClick={() => setPage('calendrier')}
          title="Calendrier"
          aria-label="Calendrier"
          aria-current={page === 'calendrier' ? 'page' : undefined}
        >
          <CalendarDays size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'recoltes' ? 'active' : ''}`}
          onClick={() => setPage('recoltes')}
          title="Récoltes"
          aria-label="Récoltes"
          aria-current={page === 'recoltes' ? 'page' : undefined}
        >
          <ShoppingBasket size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'rotation' ? 'active' : ''}`}
          onClick={() => setPage('rotation')}
          title="Plan de rotation"
          aria-label="Plan de rotation"
          aria-current={page === 'rotation' ? 'page' : undefined}
        >
          <Repeat size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'sol' ? 'active' : ''}`}
          onClick={() => setPage('sol')}
          title="Diagnostic du sol"
          aria-label="Diagnostic du sol"
          aria-current={page === 'sol' ? 'page' : undefined}
        >
          <Shovel size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'climat' ? 'active' : ''}`}
          onClick={() => setPage('climat')}
          title="Climat du terrain"
          aria-label="Climat du terrain"
          aria-current={page === 'climat' ? 'page' : undefined}
        >
          <CloudSun size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'meteo' ? 'active' : ''}`}
          onClick={() => setPage('meteo')}
          title="Météo à venir"
          aria-label="Météo à venir"
          aria-current={page === 'meteo' ? 'page' : undefined}
        >
          <CloudRain size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'chaleur' ? 'active' : ''}`}
          onClick={() => setPage('chaleur')}
          title="Chaleur et sécheresse"
          aria-label="Chaleur et sécheresse"
          aria-current={page === 'chaleur' ? 'page' : undefined}
        >
          <Thermometer size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'semences' ? 'active' : ''}`}
          onClick={() => setPage('semences')}
          title="Grainothèque"
          aria-label="Grainothèque"
          aria-current={page === 'semences' ? 'page' : undefined}
        >
          <Bean size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'ravageurs' ? 'active' : ''}`}
          onClick={() => setPage('ravageurs')}
          title="Ravageurs et auxiliaires"
          aria-label="Ravageurs et auxiliaires"
          aria-current={page === 'ravageurs' ? 'page' : undefined}
        >
          <Bug size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'fruitiers' ? 'active' : ''}`}
          onClick={() => setPage('fruitiers')}
          title="Fruitiers et vivaces"
          aria-label="Fruitiers et vivaces"
          aria-current={page === 'fruitiers' ? 'page' : undefined}
        >
          <Apple size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'arrosage' ? 'active' : ''}`}
          onClick={() => setPage('arrosage')}
          title="Arrosage"
          aria-label="Arrosage"
          aria-current={page === 'arrosage' ? 'page' : undefined}
        >
          <Droplets size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'admin' ? 'active' : ''}`}
          onClick={() => setPage('admin')}
          title="Administration"
          aria-label="Administration"
          aria-current={page === 'admin' ? 'page' : undefined}
        >
          <Settings size={18} />
        </button>
        <button
          className={`nav-btn ${page === 'apropos' ? 'active' : ''}`}
          onClick={() => setPage('apropos')}
          title="À propos"
          aria-label="À propos"
          aria-current={page === 'apropos' ? 'page' : undefined}
        >
          <Info size={18} />
        </button>
      </nav>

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
              aria-label="Ajouter un objet"
              aria-haspopup="true" aria-expanded={showAdd} data-menu="ajout"
            >
              <Plus size={18} />
            </button>
            {showAdd && (
              <div className="toolbar-dropdown">
                <button onClick={addPlanche}><LayoutGrid size={14}/> Planche</button>
                <button onClick={addArbre}><Trees size={14}/> Arbre</button>
                <button onClick={addNiveau}><Layers size={14}/> Niveau</button>
                {TYPES_SECTEUR.map(t => (
                  <button key={t.cle} onClick={() => addSecteur(t.cle)}><Wind size={14}/> Secteur : {t.libelle.toLowerCase()}</button>
                ))}
              </div>
            )}
          </div>

          {/* Filtres affichage */}
          <div className="toolbar-group relative">
            <button
              className={`tool-btn ${showFilters ? 'active' : ''}`}
              onClick={() => { setShowFilters(p => !p); setShowAdd(false) }}
              title="Filtres d'affichage"
              aria-label="Filtres d'affichage"
              aria-haspopup="true" aria-expanded={showFilters} data-menu="filtres"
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
                      aria-pressed={on}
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
          <button className="tool-btn" onClick={() => zoom(1.2)} title="Zoom +" aria-label="Zoom avant"><ZoomIn size={18}/></button>
          <button className="tool-btn" onClick={() => zoom(0.8)} title="Zoom -" aria-label="Zoom arrière"><ZoomOut size={18}/></button>
          <button className="tool-btn" onClick={recentrer} title="Recentrer sur le terrain (Ctrl+0)" aria-label="Recentrer sur le terrain"><Maximize2 size={16}/></button>
        </>
      )}

      <div className="toolbar-spacer" />

      {/* ── Zoom display ── */}
      {page === 'canvas' && (
        <div className="zoom-display" role="status" aria-label="Niveau de zoom">{transform ? `${Math.round(transform.scale * 100)}%` : ''}</div>
      )}
    </div>
  )
}
