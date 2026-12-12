import React, { useState, useEffect } from 'react'
import { useApp } from '../../AppContext'
import { db } from '../../db/database'
import { definirCuvesDePlanche, supprimerConnexionsDe } from '../../db/connexions'
import { calculerPressionPlanche, decrirePression } from '../../hydraulique'
import { BORNES, lireChamps } from '../../saisie'
import { supprimerCulturesDe } from '../../cultures'
import { supprimerPlanDe } from '../../rotation'
import CulturesPlanche from './CulturesPlanche'
import JournalPlanche from './JournalPlanche'
import ConseilPlanche from './ConseilPlanche'
import ConseilSol from '../sol/ConseilSol'
import ChoixZone from './ChoixZone'
import SecteurEditor from './SecteurEditor'
import { nomSecteur, decrireSecteur } from '../../zones'
import { TYPES_PLANCHE } from '../../planches'
import { fruitiersLivres, ficheDeLEssence } from '../../catalogue/fruitiers'
import FicheFruitier from '../fruitiers/FicheFruitier'
import {
  ChevronDown, ChevronRight, Compass, Droplets, LayoutGrid,
  Trees, Layers, Bird, Waves, Trash2, Save, Plus, Wind
} from 'lucide-react'

// ─── Section escamotable ─────────────────────────────────────────────────────
function Section({ title, icon: Icon, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="panel-section">
      <button className="panel-section-header" onClick={() => setOpen(p => !p)} aria-expanded={open}>
        <Icon size={14} />
        <span>{title}</span>
        {open ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
      </button>
      {open && <div className="panel-section-body">{children}</div>}
    </div>
  )
}

// ─── Éditeur Planche ─────────────────────────────────────────────────────────
function PlancheEditor({ obj, planches, niveaux, cuves, connexions, onSave, onDelete }) {
  const [nom, setNom]       = useState(obj.nom || '')
  const [niv, setNiv]       = useState(obj.niveauId || '')
  const [cuveIds, setCuveIds] = useState(
    () => connexions.filter(c => c.cibleType === 'planche' && c.cibleId === obj.id && c.sourceType === 'cuve').map(c => c.sourceId)
  )
  const [larg, setLarg]     = useState(obj.largeurCm || 120)
  const [long, setLong]     = useState(obj.longueurCm || 300)
  const [type, setType]     = useState(obj.type || '')
  const [prof, setProf]     = useState(obj.profondeurCm ?? '')
  const [conn, setConn]     = useState(obj.connexion || 'nonconn')
  const [tab, setTab]       = useState('dimensions')
  const [zone, setZone]     = useState(obj.zone ?? null)
  const [erreur, setErreur] = useState('')

  async function save() {
    const r = lireChamps({
      largeurCm: { texte: larg, borne: { ...BORNES.dimensionPlancheCm, libelle: 'Largeur de la planche' } },
      longueurCm: { texte: long, borne: { ...BORNES.dimensionPlancheCm, libelle: 'Longueur de la planche' } },
      // La profondeur n'est demandée que pour un bac ; sinon la valeur enregistrée reste
      ...(type === 'bac' && { profondeurCm: { texte: prof, borne: BORNES.profondeurBacCm, optionnel: true } }),
    })
    if (!r.ok) { setErreur(r.message); setTab('dimensions'); return }
    setErreur('')
    // Une planche raccordée à une cuve n'est plus « non connectée » ; sans cuve, l'état
    // « raccordée à une cuve » retombe sur « non connecté »
    let connexion = conn
    if (cuveIds.length > 0 && conn === 'nonconn') connexion = 'cuve'
    if (cuveIds.length === 0 && conn === 'cuve') connexion = 'nonconn'
    await db.planches.update(obj.id, {
      nom, ...r.valeurs, connexion, type: type || null, zone,
      niveauId: niv ? parseInt(niv) : null
    })
    await definirCuvesDePlanche(obj.id, cuveIds)
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <LayoutGrid size={14}/>
        <input className="obj-name-input" aria-label="Nom" value={nom} onChange={e => setNom(e.target.value)} />
        <button className="btn-icon danger" onClick={onDelete} aria-label="Supprimer cet objet" title="Supprimer cet objet"><Trash2 size={13} aria-hidden="true"/></button>
      </div>
      <div className="editor-tabs">
        {['dimensions', 'cultures', 'journal', 'irrigation'].map(t => (
          <button key={t} className={`editor-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'dimensions' && (
        <div className="editor-fields">
          <label>Type de planche
            <select value={type} onChange={e => setType(e.target.value)}>
              <option value="">— Non précisé</option>
              {TYPES_PLANCHE.map(t => <option key={t.cle} value={t.cle}>{t.libelle}{t.niveau === 'tradition' ? ' (tradition)' : ''}</option>)}
            </select>
          </label>
          <label>Largeur (cm)<input type="number" value={larg} onChange={e => setLarg(e.target.value)}/></label>
          <label>Longueur (cm)<input type="number" value={long} onChange={e => setLong(e.target.value)}/></label>
          {type === 'bac' && <label>Profondeur du bac (cm)<input type="number" value={prof} placeholder="à renseigner" onChange={e => setProf(e.target.value)}/></label>}
          <label>Niveau
            <select value={niv} onChange={e => setNiv(e.target.value)}>
              <option value="">— Non assigné</option>
              {niveaux.map(n => <option key={n.id} value={n.id}>{n.nom}</option>)}
            </select>
          </label>
          <ChoixZone valeur={zone} onChange={setZone} />
          <ConseilPlanche type={type} largeurCm={larg} longueurCm={long} profondeurCm={prof} />
          <ConseilSol zone={zone} type={type} />
        </div>
      )}
      {tab === 'cultures' && <CulturesPlanche planche={obj} planches={planches} />}
      {tab === 'journal' && <JournalPlanche planche={obj} />}
      {tab === 'irrigation' && (
        <div className="editor-fields">
          <label>Connexion eau
            <select value={conn} onChange={e => setConn(e.target.value)}>
              <option value="cuve">💧 Raccordée à une cuve</option>
              <option value="connecte">🔵 Connecté réseau</option>
              <option value="autonome">🟢 Autonome (pluie/manuel)</option>
              <option value="partiel">🟡 Connexion partielle</option>
              <option value="nonconn">🔴 Non connecté</option>
            </select>
          </label>
          <div className="editor-raccord">
            <span className="editor-sublabel">Cuves qui arrosent cette planche</span>
            {cuves.length === 0 && <p className="editor-hint">Aucune cuve.</p>}
            {cuves.map(c => {
              const coche = cuveIds.includes(c.id)
              const r = calculerPressionPlanche({ cuve: c, planche: { ...obj, niveauId: niv ? parseInt(niv) : null }, niveaux })
              return (
                <div key={c.id} className="raccord-cuve">
                  <label className="raccord-check">
                    <input type="checkbox" checked={coche}
                      onChange={e => setCuveIds(prev => e.target.checked ? [...prev, c.id] : prev.filter(id => id !== c.id))} />
                    {c.nom || 'Cuve'}
                  </label>
                  {coche && <small className="raccord-pression">{decrirePression(r)}</small>}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {erreur && <p className="field-error">{erreur}</p>}
      {/* Cultures et journal s'enregistrent ligne à ligne, avec leur propre bouton */}
      {tab !== 'cultures' && tab !== 'journal' && <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>}
    </div>
  )
}

// ─── Éditeur Niveau ──────────────────────────────────────────────────────────
function NiveauEditor({ obj, onSave, onDelete }) {
  const [nom, setNom] = useState(obj.nom || '')
  const [alt, setAlt] = useState(obj.altitudeCm || 0)
  const [w, setW]     = useState(obj.w || 500)
  const [h, setH]     = useState(obj.h || 300)
  const [zone, setZone] = useState(obj.zone ?? null)
  const [erreur, setErreur] = useState('')

  async function save() {
    const r = lireChamps({
      altitudeCm: { texte: alt, borne: BORNES.altitudeNiveauCm },
      w: { texte: w, borne: { ...BORNES.dimensionNiveauCm, libelle: 'Largeur du niveau' } },
      h: { texte: h, borne: { ...BORNES.dimensionNiveauCm, libelle: 'Hauteur du niveau' } },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await db.niveaux.update(obj.id, { nom, ...r.valeurs, zone })
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <Layers size={14}/>
        <input className="obj-name-input" aria-label="Nom" value={nom} onChange={e => setNom(e.target.value)} />
        <button className="btn-icon danger" onClick={onDelete} aria-label="Supprimer cet objet" title="Supprimer cet objet"><Trash2 size={13} aria-hidden="true"/></button>
      </div>
      <div className="editor-fields">
        <label>Altitude (cm)<input type="number" value={alt} onChange={e => setAlt(e.target.value)}/></label>
        <label>Largeur canvas (cm)<input type="number" value={w} onChange={e => setW(e.target.value)}/></label>
        <label>Hauteur canvas (cm)<input type="number" value={h} onChange={e => setH(e.target.value)}/></label>
        <ChoixZone valeur={zone} onChange={setZone} />
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>
    </div>
  )
}

// ─── Éditeur Cuve ────────────────────────────────────────────────────────────
function CuveEditor({ obj, niveaux, onSave, onDelete }) {
  const [nom, setNom]     = useState(obj.nom || '')
  const [cap, setCap]     = useState(obj.capaciteL || 1000)
  const [supp, setSupp]   = useState(obj.hauteurSupportCm || 0)
  const [haut, setHaut]   = useState(obj.hauteurCuveCm ?? '')
  const [niv, setNiv]     = useState(obj.niveauId || '')
  const [zone, setZone]   = useState(obj.zone ?? null)
  const [erreur, setErreur] = useState('')

  const altNiv = niveaux.find(n => n.id === parseInt(niv))?.altitudeCm
  const fondCm = altNiv === undefined ? null : altNiv + (parseFloat(supp) || 0)

  async function save() {
    const r = lireChamps({
      capaciteL: { texte: cap, borne: BORNES.capaciteCuveL },
      hauteurSupportCm: { texte: supp, borne: BORNES.hauteurSupportCm },
      hauteurCuveCm: { texte: haut, borne: BORNES.hauteurCuveCm, optionnel: true },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await db.cuves.update(obj.id, { nom, ...r.valeurs, zone, niveauId: niv ? parseInt(niv) : null })
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <Waves size={14}/>
        <input className="obj-name-input" aria-label="Nom" value={nom} onChange={e => setNom(e.target.value)} />
        <button className="btn-icon danger" onClick={onDelete} aria-label="Supprimer cet objet" title="Supprimer cet objet"><Trash2 size={13} aria-hidden="true"/></button>
      </div>
      <div className="editor-fields">
        <label>Capacité (L)<input type="number" value={cap} onChange={e => setCap(e.target.value)}/></label>
        <label>Niveau
          <select value={niv} onChange={e => setNiv(e.target.value)}>
            <option value="">— Non assigné</option>
            {niveaux.map(n => <option key={n.id} value={n.id}>{n.nom}</option>)}
          </select>
        </label>
        <label>Hauteur support (cm)<input type="number" value={supp} onChange={e => setSupp(e.target.value)}/></label>
        <label>Hauteur de la cuve (cm)<input type="number" min="0" value={haut} placeholder="à renseigner" onChange={e => setHaut(e.target.value)}/></label>
        <ChoixZone valeur={zone} onChange={setZone} />
        <div className="pression-display">
          {fondCm === null ? 'Niveau non assigné' : `Fond de la cuve : ${fondCm} cm d'altitude`}
          <br/><small>La pression se calcule par planche raccordée (onglet irrigation de la planche).</small>
        </div>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>
    </div>
  )
}

// ─── Éditeur Arbre ───────────────────────────────────────────────────────────
function ArbreEditor({ obj, onSave, onDelete }) {
  const [essence, setEssence] = useState(obj.essence || '')
  const [haut, setHaut]       = useState(obj.hauteurCm || 500)
  const [rayon, setRayon]     = useState(obj.rayonCouronneM || 2)
  const [zone, setZone]       = useState(obj.zone ?? null)
  const [erreur, setErreur]   = useState('')

  async function save() {
    const r = lireChamps({
      hauteurCm: { texte: haut, borne: BORNES.hauteurArbreCm },
      rayonCouronneM: { texte: rayon, borne: BORNES.rayonCouronneM },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await db.arbres.update(obj.id, { essence, ...r.valeurs, zone })
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <Trees size={14}/>
        <input className="obj-name-input" aria-label="Essence" value={essence} onChange={e => setEssence(e.target.value)} />
        <button className="btn-icon danger" onClick={onDelete} aria-label="Supprimer cet objet" title="Supprimer cet objet"><Trash2 size={13} aria-hidden="true"/></button>
      </div>
      <div className="editor-fields">
        <label>Essence
          <input value={essence} onChange={e => setEssence(e.target.value)} placeholder="Pommier, Chêne…" list="essences-fichees"/>
        </label>
        <datalist id="essences-fichees">
          {fruitiersLivres().fiches.map(f => <option key={f.cle} value={f.nom} />)}
        </datalist>
        <label>Hauteur estimée (cm)<input type="number" value={haut} onChange={e => setHaut(e.target.value)}/></label>
        <label>Rayon couronne (m)<input type="number" step="0.5" value={rayon} onChange={e => setRayon(e.target.value)}/></label>
        <ChoixZone valeur={zone} onChange={setZone} />
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>
      <FicheDeLArbre essence={essence} />
    </div>
  )
}

/** Fiche fruitier reliée à l'essence saisie (CDC F2.9, #36). */
function FicheDeLArbre({ essence }) {
  const fiche = ficheDeLEssence(essence)
  if (!essence.trim()) return null
  if (!fiche) {
    return <p className="small muted fiche-arbre">Aucune fiche pour cette essence. Les fiches couvrent les fruitiers, petits fruits et aromatiques vivaces (page Fruitiers et vivaces).</p>
  }
  return <div className="fiche-arbre"><FicheFruitier key={fiche.cle} fiche={fiche} titre={`Fiche : ${fiche.nom}`} /></div>
}

// ─── Éditeur Poulailler ──────────────────────────────────────────────────────
function PoulaillerEditor({ obj, onSave }) {
  const [cap, setCap]    = useState(obj.capaciteMax || 6)
  const [surf, setSurf]  = useState(obj.surfaceInterieurM2 || 4)
  const [parc, setParc]  = useState(obj.surfaceParcours || 20)
  const [zone, setZone]  = useState(obj.zone ?? null)
  const [erreur, setErreur] = useState('')

  const ponteEstimee = (obj.occupants || []).reduce((s, o) => s + (o.ponteJour || 0), 0)

  async function save() {
    const r = lireChamps({
      capaciteMax: { texte: cap, borne: BORNES.capacitePoules, entier: true },
      surfaceInterieurM2: { texte: surf, borne: BORNES.surfaceInterieureM2 },
      surfaceParcours: { texte: parc, borne: BORNES.surfaceParcoursM2 },
    })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await db.poulailler.update(obj.id, { ...r.valeurs, zone })
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <Bird size={14}/>
        <span className="obj-name-input-static">Poulailler</span>
      </div>
      <div className="editor-fields">
        <label>Capacité max (poules)<input type="number" value={cap} onChange={e => setCap(e.target.value)}/></label>
        <label>Surface intérieure (m²)<input type="number" step="0.5" value={surf} onChange={e => setSurf(e.target.value)}/></label>
        <label>Surface parcours (m²)<input type="number" value={parc} onChange={e => setParc(e.target.value)}/></label>
        <ChoixZone valeur={zone} onChange={setZone} />
        {ponteEstimee > 0 && (
          <div className="info-badge">🥚 Ponte estimée : ~{ponteEstimee.toFixed(1)} œufs/jour</div>
        )}
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>
    </div>
  )
}

// ─── Section Orientation Nord ────────────────────────────────────────────────
function NordSection({ terrain, onUpdate }) {
  const [nord, setNord] = useState(terrain?.nord ?? 0)
  // Le panneau s'affiche avant le chargement du terrain au démarrage : l'angle suit le terrain
  // enregistré quand celui-ci change (ajustement pendant le rendu, sans effet)
  const [nordSuivi, setNordSuivi] = useState(terrain?.nord)
  if (terrain?.nord !== nordSuivi) {
    setNordSuivi(terrain?.nord)
    setNord(terrain?.nord ?? 0)
  }

  async function save(val) {
    const { setSetting } = await import('../../db/database')
    await setSetting('terrain', { ...terrain, nord: parseFloat(val) })
    onUpdate()
  }

  return (
    <div className="nord-widget">
      <div className="nord-compass-large">
        <div className="nord-arrow" style={{ transform: `rotate(${nord}deg)` }}>↑</div>
        <div className="nord-label">N</div>
      </div>
      <input
        type="range" min="0" max="359"
        value={nord}
        onChange={e => { setNord(e.target.value); save(e.target.value) }}
        className="nord-slider" aria-label="Angle du Nord en degrés"
      />
      <span className="nord-val">{nord}°</span>
    </div>
  )
}

// ─── Section Eau ─────────────────────────────────────────────────────────────
function EauSection({ cuves }) {
  const totalL = cuves.reduce((s, c) => s + (c.capaciteL || 0), 0)
  return (
    <div className="eau-widget">
      <div className="eau-stat">
        <span>Stockage total</span>
        <strong>{totalL.toLocaleString()} L</strong>
      </div>
      {cuves.map(c => (
        <div key={c.id} className="cuve-mini ok">
          <span>{c.nom || 'IBC'}</span>
          <span>{c.capaciteL} L</span>
        </div>
      ))}
    </div>
  )
}

// ─── Panneau principal ───────────────────────────────────────────────────────
export default function RightPanel() {
  const {
    terrain, niveaux, planches, arbres, cuves, poulailler, connexions, secteurs,
    selectedObj, selectObject, reloadTerrain
  } = useApp()

  async function deleteSelected() {
    if (!selectedObj) return
    const { type, id } = selectedObj
    if (type === 'planche' || type === 'cuve') await supprimerConnexionsDe(type, id)
    if (type === 'planche')    { await supprimerCulturesDe(id); await supprimerPlanDe(id); await db.planches.delete(id) }
    else if (type === 'arbre') await db.arbres.delete(id)
    else if (type === 'cuve')  await db.cuves.delete(id)
    else if (type === 'niveau') await db.niveaux.delete(id)
    else if (type === 'secteur') await db.secteurs.delete(id)
    selectObject(null, null)
    await reloadTerrain()
  }

  // Objet sélectionné
  const selPlanche    = selectedObj?.type === 'planche'    ? planches.find(p => p.id === selectedObj.id) : null
  const selNiveau     = selectedObj?.type === 'niveau'     ? niveaux.find(n => n.id === selectedObj.id)  : null
  const selCuve       = selectedObj?.type === 'cuve'       ? cuves.find(c => c.id === selectedObj.id)    : null
  const selArbre      = selectedObj?.type === 'arbre'      ? arbres.find(a => a.id === selectedObj.id)   : null
  const selPoulailler = selectedObj?.type === 'poulailler' ? poulailler : null
  const selSecteur    = selectedObj?.type === 'secteur'    ? secteurs.find(s => s.id === selectedObj.id) : null

  return (
    <div className="right-panel">
      {/* Éditeur contextuel si objet sélectionné */}
      {(selPlanche || selNiveau || selCuve || selArbre || selPoulailler || selSecteur) && (
        <div className="panel-selected-editor">
          {selPlanche    && <PlancheEditor    key={selPlanche.id} obj={selPlanche} planches={planches} niveaux={niveaux} cuves={cuves} connexions={connexions} onSave={reloadTerrain} onDelete={deleteSelected} />}
          {selNiveau     && <NiveauEditor key={selNiveau.id} obj={selNiveau}     onSave={reloadTerrain} onDelete={deleteSelected} />}
          {selCuve       && <CuveEditor key={selCuve.id} obj={selCuve} niveaux={niveaux} onSave={reloadTerrain} onDelete={deleteSelected} />}
          {selArbre      && <ArbreEditor key={selArbre.id} obj={selArbre}      onSave={reloadTerrain} onDelete={deleteSelected} />}
          {selSecteur    && <SecteurEditor    key={selSecteur.id} obj={selSecteur} onSave={reloadTerrain} onDelete={deleteSelected} />}
          {selPoulailler && <PoulaillerEditor obj={selPoulailler} onSave={reloadTerrain} />}
        </div>
      )}

      <Section title="ORIENTATION NORD" icon={Compass}>
        <NordSection terrain={terrain} onUpdate={reloadTerrain} />
      </Section>

      <Section title="GESTION DE L'EAU" icon={Droplets}>
        <EauSection cuves={cuves} />
      </Section>

      <Section title="PLANCHES" icon={LayoutGrid}>
        {planches.length === 0
          ? <p className="panel-empty">Aucune planche</p>
          : planches.map(p => (
            <button
              key={p.id}
              className={`panel-list-item ${selectedObj?.type === 'planche' && selectedObj.id === p.id ? 'selected' : ''}`}
              onClick={() => selectObject('planche', p.id)}
            >
              <LayoutGrid size={12}/>
              <span>{p.nom}</span>
              <div className={`conn-dot ${p.connexion || 'nonconn'}`} />
            </button>
          ))
        }
      </Section>

      <Section title="SECTEURS" icon={Wind}>
        {secteurs.length === 0
          ? <p className="panel-empty">Aucun secteur. Ajoutez vent, soleil, eau ou gel avec le bouton +.</p>
          : secteurs.map(s => (
            <button
              key={s.id}
              className={`panel-list-item ${selectedObj?.type === 'secteur' && selectedObj.id === s.id ? 'selected' : ''}`}
              onClick={() => selectObject('secteur', s.id)}
            >
              <Wind size={11}/>
              <span>{nomSecteur(s)}</span>
              <span className="muted">{decrireSecteur(s)}</span>
            </button>
          ))
        }
      </Section>

      <Section title="ENVIRONNEMENT" icon={Trees} defaultOpen={true}>
        {/* Niveaux */}
        {niveaux.length > 0 && (
          <div className="env-subgroup">
            <span className="env-sublabel"><Layers size={11}/> Niveaux</span>
            {niveaux.map(n => (
              <button key={n.id}
                className={`panel-list-item ${selectedObj?.type === 'niveau' && selectedObj.id === n.id ? 'selected' : ''}`}
                onClick={() => selectObject('niveau', n.id)}
              >
                <Layers size={11}/>
                <span>{n.nom}</span>
                <span className="muted">{n.altitudeCm}cm</span>
              </button>
            ))}
          </div>
        )}
        {/* Arbres */}
        {arbres.length > 0 && (
          <div className="env-subgroup">
            <span className="env-sublabel"><Trees size={11}/> Arbres</span>
            {arbres.map(a => (
              <button key={a.id}
                className={`panel-list-item ${selectedObj?.type === 'arbre' && selectedObj.id === a.id ? 'selected' : ''}`}
                onClick={() => selectObject('arbre', a.id)}
              >
                <Trees size={11}/>
                <span>{a.essence}</span>
              </button>
            ))}
          </div>
        )}
        {/* Poulailler */}
        {poulailler && (
          <div className="env-subgroup">
            <span className="env-sublabel"><Bird size={11}/> Poulailler</span>
            <button
              className={`panel-list-item ${selectedObj?.type === 'poulailler' ? 'selected' : ''}`}
              onClick={() => selectObject('poulailler', poulailler.id)}
            >
              <Bird size={11}/>
              <span>Poulailler</span>
              <span className="muted">{poulailler.capaciteMax} poules</span>
            </button>
          </div>
        )}
        {/* Cuves */}
        {cuves.length > 0 && (
          <div className="env-subgroup">
            <span className="env-sublabel"><Waves size={11}/> Cuves IBC</span>
            {cuves.map(c => (
              <button key={c.id}
                className={`panel-list-item ${selectedObj?.type === 'cuve' && selectedObj.id === c.id ? 'selected' : ''}`}
                onClick={() => selectObject('cuve', c.id)}
              >
                <Waves size={11}/>
                <span>{c.nom}</span>
                <span className="muted">{c.capaciteL}L</span>
              </button>
            ))}
          </div>
        )}
        {niveaux.length === 0 && arbres.length === 0 && !poulailler && cuves.length === 0 && (
          <p className="panel-empty">Aucun élément</p>
        )}
      </Section>
    </div>
  )
}
