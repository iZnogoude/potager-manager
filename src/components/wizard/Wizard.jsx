import React, { useState } from 'react'
import { useApp } from '../../AppContext'
import { BORNES, lireNombre, lireChamps, lireGps, formaterGps, texteSaisie } from '../../saisie'
import {
  Sprout, ChevronRight, ChevronLeft, MapPin, Layers,
  Droplets, Bird, Check, Globe, Ruler
} from 'lucide-react'
import AProposPage from '../apropos/AProposPage'

const STEPS = [
  { id: 'welcome',    label: 'Bienvenue',    icon: Sprout },
  { id: 'terrain',    label: 'Terrain',      icon: Ruler },
  { id: 'gps',        label: 'Localisation', icon: Globe },
  { id: 'niveaux',    label: 'Niveaux',      icon: Layers },
  { id: 'cuves',      label: 'Cuves IBC',    icon: Droplets },
  { id: 'poulailler', label: 'Poulailler',   icon: Bird },
  { id: 'recap',      label: 'Récap',        icon: Check },
]

function StepIndicator({ current }) {
  return (
    <div className="wizard-steps">
      {STEPS.map((s, i) => {
        const Icon = s.icon
        const state = i < current ? 'done' : i === current ? 'active' : 'todo'
        return (
          <div key={s.id} className={`wizard-step-dot ${state}`} title={s.label}>
            <Icon size={14} />
          </div>
        )
      })}
    </div>
  )
}

// ─── Étape 0 : Bienvenue ─────────────────────────────────────────────────────
function StepWelcome({ onNext }) {
  return (
    <div className="wizard-body center">
      <div className="wizard-hero-icon"><Sprout size={56} /></div>
      <h1>Potager Manager</h1>
      <p className="wizard-subtitle">
        Configurons ensemble ton espace de culture.<br/>
        Ce wizard prend ~3 minutes et peut être modifié à tout moment depuis l'Administration.
      </p>
      <button className="btn-primary large" onClick={onNext}>
        Commencer <ChevronRight size={18} />
      </button>
    </div>
  )
}

// ─── Étape 1 : Terrain ───────────────────────────────────────────────────────
function StepTerrain({ data, onChange, onNext, onBack }) {
  const [erreur, setErreur] = useState('')
  const [nom, setNom] = useState(data.nom || '')
  const [largeur, setLargeur] = useState(data.largeur || '')
  const [longueur, setLongueur] = useState(data.longueur || '')
  const [nord, setNord] = useState(data.nord ?? 0)

  function save() {
    if (!nom.trim()) { setErreur('Nom du jardin : saisir un nom.'); return }
    const r = lireChamps({
      longueur: { texte: longueur, borne: BORNES.longueurTerrainM },
      largeur: { texte: largeur, borne: BORNES.largeurTerrainM },
      nord: { texte: nord, borne: BORNES.nordDeg },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    onChange({ nom, ...r.valeurs })
    onNext()
  }

  const valid = nom && largeur !== '' && longueur !== ''

  return (
    <div className="wizard-body">
      <h2><Ruler size={20}/> Dimensions de la propriété</h2>
      <div className="wizard-fields">
        <label>Nom de la propriété
          <input value={nom} onChange={e => setNom(e.target.value)} placeholder="Ex: La Ferme du Gardon" />
        </label>
        <div className="field-row">
          <label>Longueur (m)
            <input type="number" min="1" value={longueur} onChange={e => setLongueur(e.target.value)} placeholder="30" />
          </label>
          <label>Largeur (m)
            <input type="number" min="1" value={largeur} onChange={e => setLargeur(e.target.value)} placeholder="20" />
          </label>
        </div>
        <label>Angle Nord (°) — 0 = haut du plan = Nord
          <div className="north-row">
            <input type="range" min="0" max="359" value={nord} onChange={e => setNord(e.target.value)} />
            <span className="north-val">{nord}°</span>
          </div>
          <div className="north-preview">
            <div className="north-compass" style={{ transform: `rotate(${nord}deg)` }}>↑ N</div>
          </div>
        </label>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary" onClick={save} disabled={!valid}>
          Suivant <ChevronRight size={16}/>
        </button>
      </div>
    </div>
  )
}

// ─── Étape 2 : GPS ───────────────────────────────────────────────────────────
function StepGPS({ data, onChange, onNext, onBack }) {
  const [lat, setLat] = useState(texteSaisie(data.lat))
  const [lon, setLon] = useState(texteSaisie(data.lon))
  const [alt, setAlt] = useState(texteSaisie(data.altitude))
  const [erreur, setErreur] = useState('')
  const [detecting, setDetecting] = useState(false)
  const [gpsError, setGpsError] = useState('')

  function detectPosition() {
    if (!navigator.geolocation) { setGpsError('Géolocalisation non disponible'); return }
    setDetecting(true); setGpsError('')
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLat(pos.coords.latitude.toFixed(6))
        setLon(pos.coords.longitude.toFixed(6))
        if (pos.coords.altitude) setAlt(Math.round(pos.coords.altitude))
        setDetecting(false)
      },
      err => { setGpsError('Impossible de détecter la position'); setDetecting(false) }
    )
  }

  function save() {
    // Tout est facultatif : une position vide reste vide (rien n'est stocké, jamais de NaN)
    const r = lireGps(lat, lon, alt)
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    onChange(r.valeurs)
    onNext()
  }

  return (
    <div className="wizard-body">
      <h2><Globe size={20}/> Localisation GPS</h2>
      <p className="wizard-hint">Utilisée pour les calculs d'ensoleillement et les alertes météo.</p>
      <div className="wizard-fields">
        <button className="btn-secondary" onClick={detectPosition} disabled={detecting}>
          <MapPin size={16}/> {detecting ? 'Détection…' : 'Détecter ma position'}
        </button>
        {gpsError && <p className="field-error">{gpsError}</p>}
        <div className="field-row">
          <label>Latitude
            <input type="number" step="0.000001" value={lat} onChange={e => setLat(e.target.value)} placeholder="43.524" />
          </label>
          <label>Longitude
            <input type="number" step="0.000001" value={lon} onChange={e => setLon(e.target.value)} placeholder="1.082" />
          </label>
        </div>
        <label>Altitude (m)
          <input type="number" value={alt} onChange={e => setAlt(e.target.value)} placeholder="280" />
        </label>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary" onClick={save}>Suivant <ChevronRight size={16}/></button>
      </div>
    </div>
  )
}

// ─── Étape 3 : Niveaux ───────────────────────────────────────────────────────
function StepNiveaux({ data, onChange, onNext, onBack }) {
  const [erreur, setErreur] = useState('')
  const [niveaux, setNiveaux] = useState(data.length > 0 ? data : [
    { nom: 'Niveau 1 (bas)', altitudeCm: 0 },
  ])

  function addNiveau() {
    setNiveaux(prev => [...prev, { nom: `Niveau ${prev.length + 1}`, altitudeCm: 0 }])
  }

  function update(i, field, val) {
    setNiveaux(prev => prev.map((n, idx) => idx === i ? { ...n, [field]: val } : n))
  }

  function remove(i) {
    if (niveaux.length <= 1) return
    setNiveaux(prev => prev.filter((_, idx) => idx !== i))
  }

  function save() {
    const lus = []
    for (const [i, n] of niveaux.entries()) {
      if (!String(n.nom).trim()) { setErreur(`Niveau ${i + 1} : saisir un nom.`); return }
      const r = lireNombre(n.altitudeCm, { ...BORNES.altitudeNiveauCm, libelle: `Altitude du niveau ${i + 1}` })
      if (!r.ok) { setErreur(r.message); return }
      lus.push({ ...n, altitudeCm: r.valeur })
    }
    setErreur('')
    onChange(lus)
    onNext()
  }

  return (
    <div className="wizard-body">
      <h2><Layers size={20}/> Niveaux / Terrasses</h2>
      <p className="wizard-hint">Définis les différentes hauteurs de terrain (terrasses, buttes…). L'altitude 0 correspond au point le plus bas.</p>
      <div className="wizard-fields">
        {niveaux.map((n, i) => (
          <div key={i} className="niveau-row">
            <span className="niveau-num">{i + 1}</span>
            <input
              aria-label={`Nom du niveau ${i + 1}`}
              value={n.nom}
              onChange={e => update(i, 'nom', e.target.value)}
              placeholder={`Niveau ${i + 1}`}
              className="niveau-name"
            />
            <input
              aria-label={`Altitude du niveau ${i + 1} (cm)`}
              type="number" min="0"
              value={n.altitudeCm}
              onChange={e => update(i, 'altitudeCm', e.target.value)}
              placeholder="0"
              className="niveau-alt"
            />
            <span className="niveau-unit">cm</span>
            {niveaux.length > 1 && (
              <button className="btn-icon danger" onClick={() => remove(i)} aria-label={`Supprimer le niveau ${i + 1}`} title={`Supprimer le niveau ${i + 1}`}><span aria-hidden="true">✕</span></button>
            )}
          </div>
        ))}
        <button className="btn-secondary small" onClick={addNiveau}>+ Ajouter un niveau</button>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary" onClick={save}>Suivant <ChevronRight size={16}/></button>
      </div>
    </div>
  )
}

// ─── Étape 4 : Cuves IBC ─────────────────────────────────────────────────────
function StepCuves({ data, niveaux, onChange, onNext, onBack }) {
  const [erreur, setErreur] = useState('')
  const [cuves, setCuves] = useState(data.length > 0 ? data : [
    { nom: 'IBC #1', capaciteL: 1000, niveauIdx: 0, hauteurSupportCm: 0, hauteurCuveCm: '' }
  ])

  function addCuve() {
    setCuves(prev => [...prev, { nom: `IBC #${prev.length + 1}`, capaciteL: 1000, niveauIdx: 0, hauteurSupportCm: 0, hauteurCuveCm: '' }])
  }

  function update(i, field, val) {
    setCuves(prev => prev.map((c, idx) => idx === i ? { ...c, [field]: val } : c))
  }

  function remove(i) {
    setCuves(prev => prev.filter((_, idx) => idx !== i))
  }

  function save() {
    const lues = []
    for (const [i, c] of cuves.entries()) {
      const nom = c.nom || `IBC #${i + 1}`
      const r = lireChamps({
        capaciteL: { texte: c.capaciteL, borne: { ...BORNES.capaciteCuveL, libelle: `Capacité de ${nom}` } },
        hauteurSupportCm: { texte: c.hauteurSupportCm, borne: { ...BORNES.hauteurSupportCm, libelle: `Hauteur du support de ${nom}` } },
        hauteurCuveCm: { texte: c.hauteurCuveCm, borne: { ...BORNES.hauteurCuveCm, libelle: `Hauteur de ${nom}` }, optionnel: true },
      })
      if (!r.ok) { setErreur(r.message); return }
      lues.push({ ...c, ...r.valeurs, niveauIdx: parseInt(c.niveauIdx) || 0 })
    }
    setErreur('')
    onChange(lues)
    onNext()
  }

  return (
    <div className="wizard-body">
      <h2><Droplets size={20}/> Cuves IBC</h2>
      <p className="wizard-hint">Ajoute tes cuves de stockage d'eau. La pression disponible se calcule ensuite, par planche raccordée, depuis le dénivelé entre la cuve et la planche.</p>
      <div className="wizard-fields">
        {cuves.map((c, i) => (
          <div key={i} className="cuve-card">
            <div className="cuve-header">
              <input
                aria-label={`Nom de la cuve ${i + 1}`}
                value={c.nom}
                onChange={e => update(i, 'nom', e.target.value)}
                className="cuve-name"
                placeholder="Nom de la cuve"
              />
              <button className="btn-icon danger" onClick={() => remove(i)} aria-label={`Supprimer la cuve ${i + 1}`} title={`Supprimer la cuve ${i + 1}`}><span aria-hidden="true">✕</span></button>
            </div>
            <div className="field-row">
              <label>Capacité (L)
                <input type="number" min="100" value={c.capaciteL} onChange={e => update(i, 'capaciteL', e.target.value)} />
              </label>
              <label>Niveau
                <select value={c.niveauIdx} onChange={e => update(i, 'niveauIdx', e.target.value)}>
                  {niveaux.map((n, ni) => <option key={ni} value={ni}>{n.nom}</option>)}
                </select>
              </label>
              <label>Hauteur support (cm)
                <input type="number" min="0" value={c.hauteurSupportCm} onChange={e => update(i, 'hauteurSupportCm', e.target.value)} />
              </label>
              <label>Hauteur cuve (cm)
                <input type="number" min="0" placeholder="fiche du fabricant" value={c.hauteurCuveCm} onChange={e => update(i, 'hauteurCuveCm', e.target.value)} />
              </label>
            </div>
          </div>
        ))}
        <button className="btn-secondary small" onClick={addCuve}>+ Ajouter une cuve</button>
      </div>
      <div className="wizard-pression-info">
        ⚡ 1 mètre de dénivelé entre la cuve et la planche = <strong>0,0981 bar</strong>. La hauteur de la cuve permet de calculer la pression cuve pleine ; tu peux la renseigner plus tard.
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary" onClick={save}>Suivant <ChevronRight size={16}/></button>
      </div>
    </div>
  )
}

// ─── Étape 5 : Poulailler ────────────────────────────────────────────────────
function StepPoulailler({ data, onChange, onNext, onBack }) {
  const [hasPoulailler, setHasPoulailler] = useState(data !== null)
  const [erreur, setErreur] = useState('')
  const [cap, setCap] = useState(data?.capaciteMax || 6)
  const [surface, setSurface] = useState(data?.surfaceInterieurM2 || 4)
  const [parcours, setParcours] = useState(data?.surfaceParcours || 20)

  function save() {
    if (!hasPoulailler) { setErreur(''); onChange(null); onNext(); return }
    const r = lireChamps({
      capaciteMax: { texte: cap, borne: BORNES.capacitePoules, entier: true },
      surfaceInterieurM2: { texte: surface, borne: BORNES.surfaceInterieureM2 },
      surfaceParcours: { texte: parcours, borne: BORNES.surfaceParcoursM2 },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    onChange({ ...r.valeurs, occupants: [], x: 100, y: 100 })
    onNext()
  }

  return (
    <div className="wizard-body">
      <h2><Bird size={20}/> Poulailler</h2>
      <div className="wizard-fields">
        <label className="toggle-label">
          <input type="checkbox" checked={hasPoulailler} onChange={e => setHasPoulailler(e.target.checked)} />
          J'ai (ou prévois) un poulailler
        </label>
        {hasPoulailler && (
          <>
            <div className="field-row">
              <label>Capacité max (poules)
                <input type="number" min="1" value={cap} onChange={e => setCap(e.target.value)} />
              </label>
              <label>Surface intérieure (m²)
                <input type="number" min="0.5" step="0.5" value={surface} onChange={e => setSurface(e.target.value)} />
              </label>
              <label>Surface parcours (m²)
                <input type="number" min="1" value={parcours} onChange={e => setParcours(e.target.value)} />
              </label>
            </div>
            <p className="wizard-hint">Tu pourras ajouter les occupants et leurs races depuis l'Administration.</p>
          </>
        )}
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary" onClick={save}>Suivant <ChevronRight size={16}/></button>
      </div>
    </div>
  )
}

// ─── Étape 6 : Récap ─────────────────────────────────────────────────────────
function StepRecap({ wdata, onFinish, onBack, onGoTo }) {
  const { terrain, gps, niveaux, cuves, poulailler } = wdata

  return (
    <div className="wizard-body">
      <h2><Check size={20}/> Tout est prêt !</h2>
      <div className="recap-grid">
        <button type="button" className="recap-card" onClick={() => onGoTo(1)}>
          <Ruler size={16}/>
          <span className="recap-texte">
            <strong>{terrain?.nom || '—'}</strong>
            <span>{terrain?.longueur}m × {terrain?.largeur}m · Nord {terrain?.nord}°</span>
          </span>
        </button>
        <button type="button" className="recap-card" onClick={() => onGoTo(2)}>
          <Globe size={16}/>
          <span className="recap-texte">
            <strong>GPS</strong>
            <span>{formaterGps(gps)}</span>
          </span>
        </button>
        <button type="button" className="recap-card" onClick={() => onGoTo(3)}>
          <Layers size={16}/>
          <span className="recap-texte">
            <strong>{niveaux?.length} niveau{niveaux?.length > 1 ? 'x' : ''}</strong>
            <span>{niveaux?.map(n => `${n.nom} (${n.altitudeCm}cm)`).join(' · ')}</span>
          </span>
        </button>
        <button type="button" className="recap-card" onClick={() => onGoTo(4)}>
          <Droplets size={16}/>
          <span className="recap-texte">
            <strong>{cuves?.length} cuve{cuves?.length > 1 ? 's' : ''} IBC</strong>
            <span>{cuves?.reduce((s, c) => s + (parseFloat(c.capaciteL) || 0), 0)}L total</span>
          </span>
        </button>
        <button type="button" className="recap-card" onClick={() => onGoTo(5)}>
          <Bird size={16}/>
          <span className="recap-texte">
            <strong>{poulailler ? 'Poulailler prévu' : 'Pas de poulailler'}</strong>
            {poulailler && <span>Capacité {poulailler.capaciteMax} poules · {poulailler.surfaceInterieurM2}m² int.</span>}
          </span>
        </button>
      </div>
      <p className="wizard-hint" style={{ marginTop: '1rem' }}>
        Clique sur une carte pour la modifier. Tout sera modifiable depuis Administration.
      </p>
      <p className="wizard-hint">
        Ensuite, la page « Créer mon potager » guide la suite : observer le terrain, placer
        zones et planches, diagnostiquer le sol, choisir les plantes, liste de courses.
      </p>
      <div className="wizard-nav">
        <button className="btn-ghost" onClick={onBack}><ChevronLeft size={16}/> Retour</button>
        <button className="btn-primary large" onClick={onFinish}>
          <Check size={18}/> Démarrer mon potager
        </button>
      </div>
    </div>
  )
}

// ─── Wizard principal ─────────────────────────────────────────────────────────
export default function Wizard() {
  const { completeWizard } = useApp()
  const [step, setStep] = useState(0)
  const [aPropos, setAPropos] = useState(false)
  const [wdata, setWdata] = useState({
    terrain: {},
    gps: {},
    niveaux: [],
    cuves: [],
    poulailler: null,
  })

  function next() { setStep(s => s + 1) }
  function back() { setStep(s => Math.max(0, s - 1)) }
  function goTo(i) { setStep(i) }

  function updateTerrain(d)    { setWdata(p => ({ ...p, terrain: { ...p.terrain, ...d } })); }
  function updateGPS(d)        { setWdata(p => ({ ...p, gps: d })) }
  function updateNiveaux(d)    { setWdata(p => ({ ...p, niveaux: d })) }
  function updateCuves(d)      { setWdata(p => ({ ...p, cuves: d })) }
  function updatePoulailler(d) { setWdata(p => ({ ...p, poulailler: d })) }

  async function finish() {
    await completeWizard({
      terrain: { ...wdata.terrain, ...wdata.gps },
      niveaux: wdata.niveaux,
      cuves: wdata.cuves.map((c, i) => ({
        ...c,
        niveauId: wdata.niveaux[c.niveauIdx]?.id || null,
        x: 80 + i * 120, y: 80
      })),
      poulailler: wdata.poulailler,
    })
  }

  if (aPropos) {
    return (
      <div className="wizard-overlay">
        <main className="wizard-container wizard-apropos">
          <button type="button" className="btn-primary small" onClick={() => setAPropos(false)}>Retour à l&apos;assistant</button>
          <AProposPage />
        </main>
      </div>
    )
  }

  return (
    <div className="wizard-overlay">
      <div className="wizard-container">
        <StepIndicator current={step} />
        {step === 0 && <StepWelcome onNext={next} />}
        {step === 1 && <StepTerrain data={wdata.terrain} onChange={updateTerrain} onNext={next} onBack={back} />}
        {step === 2 && <StepGPS data={wdata.gps} onChange={updateGPS} onNext={next} onBack={back} />}
        {step === 3 && <StepNiveaux data={wdata.niveaux} onChange={updateNiveaux} onNext={next} onBack={back} />}
        {step === 4 && <StepCuves data={wdata.cuves} niveaux={wdata.niveaux} onChange={updateCuves} onNext={next} onBack={back} />}
        {step === 5 && <StepPoulailler data={wdata.poulailler} onChange={updatePoulailler} onNext={next} onBack={back} />}
        {step === 6 && <StepRecap wdata={wdata} onFinish={finish} onBack={back} onGoTo={goTo} />}
        <button type="button" className="lien-apropos" onClick={() => setAPropos(true)}>À propos et licences</button>
      </div>
    </div>
  )
}
