import React, { useState, useEffect } from 'react'
import { useApp } from '../../AppContext'
import { db } from '../../db/database'
import { calculerPressionPlanche, decrirePression, BAR_PAR_METRE } from '../../hydraulique'
import { Droplets, Plus, Zap, AlertTriangle, Check, Trash2, Save } from 'lucide-react'

const TYPES_MATERIEL = [
  'Programmateur', 'Tuyau poreux', 'Goutte-à-goutte',
  'Aspersion', 'Pompe', 'Vanne', 'Filtre', 'Autre'
]

function MaterielCard({ item, onUpdate, onDelete }) {
  const [nom, setNom]     = useState(item.nom)
  const [marque, setMar]  = useState(item.marque || '')
  const [modele, setMod]  = useState(item.modele || '')
  const [type, setType]   = useState(item.type || 'Autre')
  const [actif, setActif] = useState(item.actif !== false)
  const [specs, setSpecs] = useState(item.specs || '')
  const [open, setOpen]   = useState(false)

  async function save() {
    await db.materielArrosage.update(item.id, { nom, marque, modele, type, actif, specs })
    onUpdate()
  }

  return (
    <div className={`materiel-card ${actif ? '' : 'inactive'}`}>
      <button type="button" className="materiel-header" onClick={() => setOpen(p => !p)} aria-expanded={open}>
        <span className={`materiel-badge type-${type.toLowerCase().replace(/\s/g, '-')}`}>{type}</span>
        <strong>{item.nom}</strong>
        <span className={`status-dot ${actif ? 'active' : 'inactive'}`} role="img" aria-label={actif ? 'En service' : 'Hors service'} />
      </button>
      {open && (
        <div className="materiel-body">
          <div className="field-row">
            <label>Nom<input value={nom} onChange={e => setNom(e.target.value)} /></label>
            <label>Marque<input value={marque} onChange={e => setMar(e.target.value)} /></label>
            <label>Modèle<input value={modele} onChange={e => setMod(e.target.value)} /></label>
          </div>
          <div className="field-row">
            <label>Type
              <select value={type} onChange={e => setType(e.target.value)}>
                {TYPES_MATERIEL.map(t => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="toggle-label">
              <input type="checkbox" checked={actif} onChange={e => setActif(e.target.checked)} />
              Actif
            </label>
          </div>
          <label>Caractéristiques techniques
            <textarea value={specs} onChange={e => setSpecs(e.target.value)} rows="2" placeholder="Débit, pression min/max, raccords…" />
          </label>
          <div className="materiel-actions">
            <button className="btn-primary small" onClick={save}><Save size={13}/> Sauver</button>
            <button className="btn-icon danger" onClick={onDelete} aria-label={`Supprimer ${item.nom}`} title={`Supprimer ${item.nom}`}><Trash2 size={13} aria-hidden="true"/></button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ArrosagePage() {
  const { cuves, planches, niveaux, connexions } = useApp()
  const [materiel, setMateriel] = useState([])

  useEffect(() => { db.materielArrosage.toArray().then(setMateriel) }, [])

  async function addMateriel() {
    await db.materielArrosage.add({
      nom: 'Nouveau matériel', type: 'Autre', actif: true
    })
    db.materielArrosage.toArray().then(setMateriel)
  }

  async function delMateriel(id) {
    await db.materielArrosage.delete(id)
    db.materielArrosage.toArray().then(setMateriel)
  }

  // Stats dashboard
  const totalStockage = cuves.reduce((s, c) => s + (c.capaciteL || 0), 0)
  // Raccordements cuve → planche (table `connexions`) et pression de chacun
  const raccordements = connexions
    .filter(c => c.sourceType === 'cuve' && c.cibleType === 'planche')
    .map(c => {
      const cuve = cuves.find(x => x.id === c.sourceId)
      const planche = planches.find(x => x.id === c.cibleId)
      if (!cuve || !planche) return null
      return { cuve, planche, pression: calculerPressionPlanche({ cuve, planche, niveaux }) }
    })
    .filter(Boolean)
  const planchesAlert      = planches.filter(p => p.connexion === 'nonconn')

  return (
    <div className="arrosage-page">
      <h2 className="page-title"><Droplets size={20}/> Gestion de l'arrosage</h2>

      {/* Dashboard stats */}
      <div className="arrosage-dashboard">
        <div className="dash-card">
          <Droplets size={24} className="dash-icon blue" />
          <div>
            <strong>{totalStockage.toLocaleString()} L</strong>
            <span>Stockage total</span>
          </div>
        </div>
        <div className="dash-card">
          <Zap size={24} className="dash-icon" />
          <div>
            <strong>{cuves.length} cuve{cuves.length > 1 ? 's' : ''}</strong>
            <span>{cuves.map(c => c.nom).join(' · ') || 'Aucune cuve'}</span>
          </div>
        </div>
        <div className={`dash-card ${planchesAlert.length > 0 ? 'alert' : 'ok'}`}>
          {planchesAlert.length > 0
            ? <AlertTriangle size={24} className="dash-icon warn" />
            : <Check size={24} className="dash-icon ok" />
          }
          <div>
            <strong>{planchesAlert.length} alerte{planchesAlert.length !== 1 ? 's' : ''}</strong>
            <span>
              {planchesAlert.length > 0
                ? `Planches non connectées : ${planchesAlert.map(p => p.nom).join(', ')}`
                : 'Toutes les planches sont alimentées'
              }
            </span>
          </div>
        </div>
      </div>

      {/* Schéma logique cuves → zones */}
      <div className="arrosage-schema">
        <h3>Schéma logique</h3>
        <div className="schema-flow">
          {cuves.map(c => {
            const connected = raccordements.filter(r => r.cuve.id === c.id).map(r => r.planche)
            return (
              <div key={c.id} className="schema-cuve">
                <div className="schema-node cuve">
                  💧 {c.nom}<br/>
                  <small>{c.capaciteL} L</small>
                </div>
                <div className="schema-arrow">→</div>
                <div className="schema-zones">
                  {connected.length > 0
                    ? connected.map(p => (
                      <div key={p.id} className="schema-node zone">{p.nom}</div>
                    ))
                    : <div className="schema-node empty">Aucune zone connectée</div>
                  }
                </div>
              </div>
            )
          })}
          {cuves.length === 0 && <p className="panel-empty">Aucune cuve configurée</p>}
        </div>
      </div>

      {/* Pression disponible par planche raccordée */}
      <div className="arrosage-pression">
        <h3>Pression par planche raccordée</h3>
        {raccordements.length === 0
          ? <p className="panel-empty">Aucune planche raccordée. Raccorde une cuve depuis l'onglet irrigation d'une planche.</p>
          : (
            <table className="admin-table">
              <thead><tr><th>Planche</th><th>Cuve</th><th>Pression disponible</th></tr></thead>
              <tbody>
                {raccordements.map(r => (
                  <tr key={`${r.cuve.id}-${r.planche.id}`}>
                    <td>{r.planche.nom}</td>
                    <td>{r.cuve.nom}</td>
                    <td>{decrirePression(r.pression)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      </div>

      {/* Liste matériel */}
      <div className="materiel-section">
        <div className="admin-section-header">
          <h3>Matériel d'arrosage</h3>
          <button className="btn-secondary small" onClick={addMateriel}><Plus size={14}/> Nouveau matériel</button>
        </div>
        {materiel.length === 0
          ? <p className="panel-empty">Aucun matériel déclaré. Ajoute tes programmateurs, tuyaux poreux, etc.</p>
          : materiel.map(m => (
            <MaterielCard
              key={m.id}
              item={m}
              onUpdate={() => db.materielArrosage.toArray().then(setMateriel)}
              onDelete={() => delMateriel(m.id)}
            />
          ))
        }
      </div>

      {/* Info pression */}
      <div className="arrosage-info-box">
        <strong>⚡ Calcul de la pression gravitaire</strong>
        <ul>
          <li>1 mètre de dénivelé = {BAR_PAR_METRE.toString().replace('.', ',')} bar.</li>
          <li>Le dénivelé se mesure entre le niveau de l'eau dans la cuve et la planche arrosée.</li>
          <li>Cuve presque vide : niveau d'eau au fond de la cuve. Cuve pleine : fond + hauteur de la cuve.</li>
          <li>Le minimum de pression de ton matériel dépend de sa fiche fabricant ; la comparaison viendra avec le catalogue de matériel.</li>
        </ul>
      </div>
    </div>
  )
}
