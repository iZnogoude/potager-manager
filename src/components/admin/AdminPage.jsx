import React, { useState, useEffect, lazy, Suspense } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useApp } from '../../AppContext'
import { supprimerConnexionsDe } from '../../db/connexions'
import { db, setSetting } from '../../db/database'
import TabSauvegarde from './TabSauvegarde'
import TabAssociations from './TabAssociations'
import TabPlantes from './TabPlantes'
import SectionGel from '../gel/SectionGel'
import SectionVoisinage from './SectionVoisinage'
import SectionRotation from './SectionRotation'
import { lireCarteActive, activerCarte, HOTE_TUILES, capHautDuPlan } from '../../carte'
import { BORNES, lireChamps, lireGps, lireNombre, texteSaisie } from '../../saisie'
import {
  Settings, Sprout, Bird, MapPin, Save,
  Plus, Trash2, Check, RefreshCw, Archive, Handshake
} from 'lucide-react'

// La carte (Leaflet) n'est chargée que si le jardinier l'active
const CarteTerrain = lazy(() => import('../carte/CarteTerrain'))

// ─── Onglet Terrain (réouvre le wizard partiel) ──────────────────────────────
function TabTerrain({ terrain, onUpdate, resetWizard }) {
  const [nom,  setNom]  = useState(terrain?.nom || '')
  const [lon,  setLon]  = useState(terrain?.longueur || '')
  const [lar,  setLar]  = useState(terrain?.largeur || '')
  const [lat,  setLat]  = useState(texteSaisie(terrain?.lat))
  const [lng,  setLng]  = useState(texteSaisie(terrain?.lon))
  const [alt,  setAlt]  = useState(texteSaisie(terrain?.altitude))
  const [nord, setNord] = useState(terrain?.nord ?? 0)
  const [saved, setSaved] = useState(false)
  const [erreur, setErreur] = useState('')
  const carteActive = useLiveQuery(lireCarteActive, [], false)

  // position choisie sur la carte : remplit les champs, enregistrée avec le bouton Enregistrer
  function placerSurCarte(p) {
    setLat(String(p.lat))
    setLng(String(p.lon))
  }

  async function save() {
    if (!nom.trim()) { setErreur('Nom du jardin : saisir un nom.'); return }
    const dims = lireChamps({
      longueur: { texte: lon, borne: BORNES.longueurTerrainM },
      largeur: { texte: lar, borne: BORNES.largeurTerrainM },
      nord: { texte: nord, borne: BORNES.nordDeg },
    })
    if (!dims.ok) { setErreur(dims.message); return }
    const gps = lireGps(lat, lng, alt)
    if (!gps.ok) { setErreur(gps.message); return }
    setErreur('')
    await setSetting('terrain', { nom, ...dims.valeurs, ...gps.valeurs })
    await onUpdate()
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  function detectGPS() {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(pos => {
      setLat(pos.coords.latitude.toFixed(6))
      setLng(pos.coords.longitude.toFixed(6))
      if (pos.coords.altitude) setAlt(Math.round(pos.coords.altitude))
    })
  }

  return (
    <div className="admin-tab-content">
      <h3>Paramètres du terrain</h3>
      <div className="admin-fields">
        <label>Nom du jardin
          <input value={nom} onChange={e => setNom(e.target.value)} />
        </label>
        <div className="field-row">
          <label>Longueur (m)
            <input type="number" value={lon} onChange={e => setLon(e.target.value)} />
          </label>
          <label>Largeur (m)
            <input type="number" value={lar} onChange={e => setLar(e.target.value)} />
          </label>
        </div>
        <h4>Géolocalisation</h4>
        <button className="btn-secondary small" onClick={detectGPS}>
          <MapPin size={14}/> Détecter ma position
        </button>
        <div className="field-row">
          <label>Latitude
            <input type="number" step="0.000001" value={lat} onChange={e => setLat(e.target.value)} />
          </label>
          <label>Longitude
            <input type="number" step="0.000001" value={lng} onChange={e => setLng(e.target.value)} />
          </label>
          <label>Altitude (m)
            <input type="number" value={alt} onChange={e => setAlt(e.target.value)} />
          </label>
        </div>
        <h4>Carte (facultative)</h4>
        <label className="toggle-label">
          <input type="checkbox" checked={carteActive} onChange={e => activerCarte(e.target.checked)} />
          Afficher la carte OpenStreetMap pour placer le terrain (télécharge ses tuiles depuis un serveur en ligne)
        </label>
        {carteActive && (
          <>
            <div className="info-badge small">
              <p>Tant que la carte est affichée, votre navigateur télécharge ses tuiles depuis{' '}
                <code>{HOTE_TUILES.replace('https://', '')}</code> (OpenStreetMap) : cela révèle la zone regardée,
                votre adresse IP et le nom de votre navigateur.</p>
              <p>Le nom du jardin, le plan et les cultures ne partent pas. Décochez pour fermer la carte ;
                le reste de l&apos;application fonctionne sans elle et sans réseau.</p>
            </div>
            <Suspense fallback={<p className="muted small">Chargement de la carte…</p>}>
              <CarteTerrain lat={lat} lon={lng} nord={Number(nord)} onPosition={placerSurCarte} />
            </Suspense>
            <p className="small muted">
              Cliquez sur la carte ou déplacez le repère pour remplir latitude et longitude, puis
              enregistrez. Le haut du plan regarde actuellement vers le cap {capHautDuPlan(nord)}° ;
              réglez l&apos;angle Nord ci-dessous pour l&apos;aligner sur votre terrain.
            </p>
          </>
        )}
        <h4>Orientation</h4>
        <label>Angle Nord (°)
          <div className="north-row">
            <input type="range" min="0" max="359" value={nord} onChange={e => setNord(e.target.value)} />
            <span className="north-val">{nord}°</span>
          </div>
        </label>
        {erreur && <p className="field-error">{erreur}</p>}
        <div className="admin-actions">
          <button className="btn-primary" onClick={save}>
            {saved ? <><Check size={14}/> Sauvegardé</> : <><Save size={14}/> Enregistrer</>}
          </button>
          <button className="btn-ghost" onClick={resetWizard}>
            <RefreshCw size={14}/> Relancer le wizard
          </button>
        </div>
      </div>
      <SectionGel />
      <SectionVoisinage />
      <SectionRotation />
    </div>
  )
}

// ─── Onglet Niveaux ──────────────────────────────────────────────────────────
function TabNiveaux({ niveaux, onUpdate }) {
  const [erreur, setErreur] = useState('')
  async function add() {
    await db.niveaux.add({ nom: 'Nouveau niveau', altitudeCm: 0, x: 50, y: 50, w: 400, h: 250 })
    onUpdate()
  }
  async function update(id, field, val, input) {
    let v = val
    if (field !== 'nom') {
      const r = lireNombre(val, BORNES.altitudeNiveauCm)
      if (!r.ok) {
        setErreur(r.message)
        if (input) input.value = niveaux.find(n => n.id === id)?.[field] ?? ''
        return
      }
      v = r.valeur
    }
    setErreur('')
    await db.niveaux.update(id, { [field]: v })
    onUpdate()
  }
  async function del(id) {
    await db.niveaux.delete(id); onUpdate()
  }

  return (
    <div className="admin-tab-content">
      <div className="admin-section-header">
        <h3>Niveaux / Terrasses</h3>
        <button className="btn-secondary small" onClick={add}><Plus size={14}/> Ajouter</button>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <table className="admin-table">
        <thead><tr><th>Nom</th><th>Altitude (cm)</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {niveaux.map(n => (
            <tr key={n.id}>
              <td><input aria-label={`Nom du niveau ${n.nom}`} defaultValue={n.nom} onBlur={e => update(n.id, 'nom', e.target.value)} /></td>
              <td><input aria-label={`Altitude (cm) du niveau ${n.nom}`} type="number" defaultValue={n.altitudeCm} onBlur={e => update(n.id, 'altitudeCm', e.target.value, e.target)} /></td>
              <td><button className="btn-icon danger" onClick={() => del(n.id)} aria-label={`Supprimer le niveau ${n.nom}`} title={`Supprimer le niveau ${n.nom}`}><Trash2 size={13} aria-hidden="true"/></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ─── Onglet Cuves ─────────────────────────────────────────────────────────────
function TabCuves({ cuves, niveaux, onUpdate }) {
  const [erreur, setErreur] = useState('')
  async function add() {
    await db.cuves.add({ nom: `IBC #${cuves.length + 1}`, capaciteL: 1000, hauteurSupportCm: 0, x: 100, y: 100 })
    onUpdate()
  }
  const CHAMPS = {
    capaciteL: [BORNES.capaciteCuveL, false],
    hauteurSupportCm: [BORNES.hauteurSupportCm, false],
    hauteurCuveCm: [BORNES.hauteurCuveCm, true],  // facultatif : vide = à renseigner
  }
  async function update(id, field, val, input) {
    let v
    if (field === 'nom') v = val
    else if (field === 'niveauId') v = val === '' ? null : parseInt(val)
    else {
      const [borne, optionnel] = CHAMPS[field]
      const r = lireNombre(val, borne, { optionnel })
      if (!r.ok) {
        setErreur(r.message)
        if (input) input.value = cuves.find(c => c.id === id)?.[field] ?? ''
        return
      }
      v = r.valeur
    }
    setErreur('')
    await db.cuves.update(id, { [field]: v }); onUpdate()
  }
  async function del(id) { await supprimerConnexionsDe('cuve', id); await db.cuves.delete(id); onUpdate() }

  return (
    <div className="admin-tab-content">
      <div className="admin-section-header">
        <h3>Cuves IBC</h3>
        <button className="btn-secondary small" onClick={add}><Plus size={14}/> Ajouter</button>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <table className="admin-table">
        <thead><tr><th>Nom</th><th>Capacité (L)</th><th>Niveau</th><th>Support (cm)</th><th>Hauteur cuve (cm)</th><th>Fond (cm)</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {cuves.map(c => {
            const niv = niveaux.find(n => n.id === c.niveauId)
            const fond = niv ? niv.altitudeCm + (c.hauteurSupportCm || 0) : null
            return (
              <tr key={c.id}>
                <td><input aria-label={`Nom de la cuve ${c.nom}`} defaultValue={c.nom} onBlur={e => update(c.id, 'nom', e.target.value)} /></td>
                <td><input aria-label={`Capacité (L) de la cuve ${c.nom}`} type="number" defaultValue={c.capaciteL} onBlur={e => update(c.id, 'capaciteL', e.target.value, e.target)} /></td>
                <td>
                  <select aria-label={`Niveau de la cuve ${c.nom}`} defaultValue={c.niveauId || ''} onChange={e => update(c.id, 'niveauId', e.target.value)}>
                    <option value="">—</option>
                    {niveaux.map(n => <option key={n.id} value={n.id}>{n.nom}</option>)}
                  </select>
                </td>
                <td><input aria-label={`Hauteur du support (cm) de la cuve ${c.nom}`} type="number" defaultValue={c.hauteurSupportCm} onBlur={e => update(c.id, 'hauteurSupportCm', e.target.value, e.target)} /></td>
                <td><input aria-label={`Hauteur (cm) de la cuve ${c.nom}`} type="number" min="0" placeholder="à renseigner" defaultValue={c.hauteurCuveCm ?? ''} onBlur={e => update(c.id, 'hauteurCuveCm', e.target.value, e.target)} /></td>
                <td title="Altitude du fond de la cuve : niveau + support">{fond === null ? 'niveau non assigné' : fond}</td>
                <td><button className="btn-icon danger" onClick={() => del(c.id)} aria-label={`Supprimer la cuve ${c.nom}`} title={`Supprimer la cuve ${c.nom}`}><Trash2 size={13} aria-hidden="true"/></button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ─── Onglet Poulailler ───────────────────────────────────────────────────────
function TabPoulailler({ poulailler, onUpdate }) {
  const [races, setRaces]   = useState([])
  const [allRaces, setAllRaces] = useState([])

  useEffect(() => {
    db.races.toArray().then(setAllRaces)
  }, [])

  async function addOccupant() {
    if (!poulailler) return
    const occ = [...(poulailler.occupants || []), { raceNom: 'Gasconne', ponteJour: 0.55, nom: '' }]
    await db.poulailler.update(poulailler.id, { occupants: occ }); onUpdate()
  }

  async function removeOccupant(i) {
    const occ = [...(poulailler.occupants || [])]
    occ.splice(i, 1)
    await db.poulailler.update(poulailler.id, { occupants: occ }); onUpdate()
  }

  async function updateOccupant(i, field, val) {
    const occ = [...(poulailler.occupants || [])]
    occ[i] = { ...occ[i], [field]: val }
    if (field === 'raceNom') {
      const race = allRaces.find(r => r.nom === val)
      if (race) occ[i].ponteJour = race.ponteJour
    }
    await db.poulailler.update(poulailler.id, { occupants: occ }); onUpdate()
  }

  if (!poulailler) return (
    <div className="admin-tab-content">
      <p className="panel-empty">Pas de poulailler configuré. Relancer le wizard pour en ajouter un.</p>
    </div>
  )

  const ponteTotal = (poulailler.occupants || []).reduce((s, o) => s + (o.ponteJour || 0), 0)

  return (
    <div className="admin-tab-content">
      <h3>Poulailler</h3>
      <div className="info-badge">
        🥚 Ponte totale estimée : <strong>~{ponteTotal.toFixed(1)} œufs/jour</strong>
        &nbsp;·&nbsp; {(poulailler.occupants || []).length}/{poulailler.capaciteMax} places
      </div>
      <div className="admin-section-header">
        <h4>Occupants</h4>
        <button className="btn-secondary small" onClick={addOccupant}><Plus size={14}/> Ajouter une poule</button>
      </div>
      <table className="admin-table">
        <thead><tr><th>Nom (optionnel)</th><th>Race</th><th>Ponte/jour</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {(poulailler.occupants || []).map((o, i) => (
            <tr key={i}>
              <td><input aria-label={`Nom de la poule ${i + 1}`} defaultValue={o.nom} onBlur={e => updateOccupant(i, 'nom', e.target.value)} placeholder="Ex: Kiki" /></td>
              <td>
                <select aria-label={`Race de la poule ${i + 1}`} value={o.raceNom} onChange={e => updateOccupant(i, 'raceNom', e.target.value)}>
                  {allRaces.map(r => <option key={r.id} value={r.nom}>{r.nom}</option>)}
                </select>
              </td>
              <td>{o.ponteJour}</td>
              <td><button className="btn-icon danger" onClick={() => removeOccupant(i)} aria-label={`Supprimer la poule ${o.nom || i + 1}`} title={`Supprimer la poule ${o.nom || i + 1}`}><Trash2 size={13} aria-hidden="true"/></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ─── Onglet Races de poules ──────────────────────────────────────────────────
function TabRaces() {
  const [races, setRaces] = useState([])
  useEffect(() => { db.races.toArray().then(setRaces) }, [])

  async function update(id, field, val) {
    await db.races.update(id, { [field]: field === 'nom' || field === 'adaptation' || field === 'description' ? val : parseFloat(val) })
    db.races.toArray().then(setRaces)
  }

  async function add() {
    await db.races.add({ nom: 'Nouvelle race', ponteJour: 0.6, adaptation: '', rusticite: 3, description: '' })
    db.races.toArray().then(setRaces)
  }

  async function del(id) { await db.races.delete(id); db.races.toArray().then(setRaces) }

  return (
    <div className="admin-tab-content">
      <div className="admin-section-header">
        <h3>Races de poules</h3>
        <button className="btn-secondary small" onClick={add}><Plus size={14}/> Ajouter</button>
      </div>
      <table className="admin-table">
        <thead><tr><th>Race</th><th>Ponte/j</th><th>Rusticité</th><th>Adaptation</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {races.map(r => (
            <tr key={r.id}>
              <td><input aria-label={`Nom de la race ${r.nom}`} defaultValue={r.nom} onBlur={e => update(r.id, 'nom', e.target.value)} /></td>
              <td><input aria-label={`Ponte par jour de la race ${r.nom}`} type="number" step="0.05" min="0" max="1" defaultValue={r.ponteJour} onBlur={e => update(r.id, 'ponteJour', e.target.value)} /></td>
              <td><input aria-label={`Rusticité de la race ${r.nom}`} type="number" min="1" max="5" defaultValue={r.rusticite} onBlur={e => update(r.id, 'rusticite', e.target.value)} /></td>
              <td><input aria-label={`Adaptation de la race ${r.nom}`} defaultValue={r.adaptation} onBlur={e => update(r.id, 'adaptation', e.target.value)} /></td>
              <td><button className="btn-icon danger" onClick={() => del(r.id)} aria-label={`Supprimer la race ${r.nom}`} title={`Supprimer la race ${r.nom}`}><Trash2 size={13} aria-hidden="true"/></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ─── Page Admin principale ────────────────────────────────────────────────────
const TABS = [
  { id: 'terrain',    label: 'Terrain',    icon: MapPin },
  { id: 'niveaux',    label: 'Niveaux',    icon: Settings },
  { id: 'cuves',      label: 'Cuves',      icon: Settings },
  { id: 'poulailler', label: 'Poulailler', icon: Bird },
  { id: 'plantes',    label: 'Plantes',    icon: Sprout },
  { id: 'associations', label: 'Associations', icon: Handshake },
  { id: 'races',      label: 'Races',      icon: Bird },
  { id: 'sauvegarde', label: 'Sauvegarde', icon: Archive },
]

export default function AdminPage() {
  const { terrain, niveaux, cuves, poulailler, reloadTerrain, resetWizard, rechargerDonnees } = useApp()
  const [tab, setTab] = useState('terrain')

  return (
    <div className="admin-page">
      <div className="admin-sidebar">
        <h2 className="admin-title"><Settings size={16}/> Administration</h2>
        {TABS.map(t => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              className={`admin-nav-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <Icon size={14}/> {t.label}
            </button>
          )
        })}
      </div>
      <div className="admin-content">
        {tab === 'terrain'    && <TabTerrain terrain={terrain} onUpdate={reloadTerrain} resetWizard={resetWizard} />}
        {tab === 'niveaux'    && <TabNiveaux niveaux={niveaux} onUpdate={reloadTerrain} />}
        {tab === 'cuves'      && <TabCuves cuves={cuves} niveaux={niveaux} onUpdate={reloadTerrain} />}
        {tab === 'poulailler' && <TabPoulailler poulailler={poulailler} onUpdate={reloadTerrain} />}
        {tab === 'plantes'    && <TabPlantes onSaisirGel={() => setTab('terrain')} />}
        {tab === 'associations' && <TabAssociations />}
        {tab === 'races'      && <TabRaces />}
        {tab === 'sauvegarde' && <TabSauvegarde onImport={rechargerDonnees} />}
      </div>
    </div>
  )
}
