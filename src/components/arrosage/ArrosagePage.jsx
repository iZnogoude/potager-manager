import React, { useState, useEffect } from 'react'
import { useApp } from '../../AppContext'
import { db } from '../../db/database'
import { calculerPressionPlanche, controlerMateriel, decrirePression, BAR_PAR_METRE } from '../../hydraulique'
import { TYPES_MATERIEL, typeMateriel, formaterPlage } from '../../catalogue/materiel'
import { BORNES, lireChamps, texteSaisie } from '../../saisie'
import SOURCES from '../../data/sources.json'
import BesoinEau from './BesoinEau'
import RestrictionsEau from './RestrictionsEau'
import { Droplets, Plus, Zap, AlertTriangle, Check, Trash2, Save } from 'lucide-react'

const nomType = cle => typeMateriel(cle)?.nom ?? cle ?? 'Autre'
const sourceDe = id => SOURCES.sources.find(s => s.id === id)

/** Repères publiés pour un type : jamais appliqués au contrôle, seulement montrés. */
function Reperes({ type }) {
  return (
    <div className="materiel-reperes">
      {type.plages.map(p => {
        const source = sourceDe(p.source)
        const niveau = SOURCES.niveaux[source.niveau]
        return (
          <p key={p.modele}>
            {p.modele} : <strong>{formaterPlage(p)}</strong> (annoncé : {p.annonce}){' '}
            <span className={`niveau-badge niveau-${source.niveau}`} title={niveau.sens}>{niveau.libelle}</span>{' '}
            <a href={source.url} target="_blank" rel="noreferrer">{source.court}</a>
          </p>
        )
      })}
      {type.sansPlage && <p>{type.sansPlage}</p>}
      {type.remarque && <p>{type.remarque}</p>}
      {type.filtreConseille && <p>Filtre conseillé en amont (fabricants).</p>}
    </div>
  )
}

function MaterielCard({ item, planches, onUpdate, onDelete }) {
  const [nom, setNom]     = useState(item.nom)
  const [marque, setMar]  = useState(item.marque || '')
  const [modele, setMod]  = useState(item.modele || '')
  const [type, setType]   = useState(item.type || 'Autre')
  const [actif, setActif] = useState(item.actif !== false)
  const [specs, setSpecs] = useState(item.specs || '')
  const [min, setMin]     = useState(texteSaisie(item.pressionMinBar))
  const [max, setMax]     = useState(texteSaisie(item.pressionMaxBar))
  const [source, setSrc]  = useState(item.source || '')
  const [plancheIds, setPlancheIds] = useState(item.plancheIds ?? [])
  const [erreur, setErreur] = useState('')
  const [open, setOpen]   = useState(false)

  async function save() {
    const r = lireChamps({
      pressionMinBar: { texte: min, borne: { ...BORNES.pressionBar, libelle: 'Pression minimale' }, optionnel: true },
      pressionMaxBar: { texte: max, borne: { ...BORNES.pressionBar, libelle: 'Pression maximale' }, optionnel: true },
    })
    if (!r.ok) return setErreur(r.message)
    const { pressionMinBar, pressionMaxBar } = r.valeurs
    if (pressionMinBar !== null && pressionMaxBar !== null && pressionMinBar > pressionMaxBar) {
      return setErreur('La pression minimale dépasse la maximale.')
    }
    setErreur('')
    await db.materielArrosage.update(item.id, { nom, marque, modele, type, actif, specs, ...r.valeurs, source, plancheIds })
    onUpdate()
  }

  const fiche = typeMateriel(type)
  const connu = fiche || type === 'Autre'

  return (
    <div className={`materiel-card ${actif ? '' : 'inactive'}`}>
      <button type="button" className="materiel-header" onClick={() => setOpen(p => !p)} aria-expanded={open}>
        <span className="materiel-badge">{nomType(item.type)}</span>
        <strong>{item.nom}</strong>
        <span className={`status-dot ${item.actif !== false ? 'active' : 'inactive'}`} role="img" aria-label={item.actif !== false ? 'En service' : 'Hors service'} />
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
                {!connu && <option value={type}>{type} (à préciser)</option>}
                {TYPES_MATERIEL.map(t => <option key={t.cle} value={t.cle}>{t.nom}</option>)}
                <option value="Autre">Autre</option>
              </select>
            </label>
            <label className="toggle-label">
              <input type="checkbox" checked={actif} onChange={e => setActif(e.target.checked)} />
              Actif
            </label>
          </div>
          {fiche && <Reperes type={fiche} />}
          <div className="field-row">
            <label>Pression minimale (bar)<input inputMode="decimal" value={min} onChange={e => setMin(e.target.value)} /></label>
            <label>Pression maximale (bar)<input inputMode="decimal" value={max} onChange={e => setMax(e.target.value)} /></label>
            <label>Source de ces valeurs<input value={source} onChange={e => setSrc(e.target.value)} placeholder="Notice, emballage, site du fabricant…" /></label>
          </div>
          <p className="muted small">Reprenez la fiche de votre modèle. 1 bar = 14,5 PSI.</p>
          <fieldset className="materiel-planches">
            <legend>Planches arrosées avec ce matériel</legend>
            {planches.length === 0 && <p className="muted small">Aucune planche.</p>}
            {planches.map(p => (
              <label key={p.id}>
                <input type="checkbox" checked={plancheIds.includes(p.id)}
                  onChange={e => setPlancheIds(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))} />
                {p.nom}
              </label>
            ))}
          </fieldset>
          <label>Notes
            <textarea value={specs} onChange={e => setSpecs(e.target.value)} rows="2" placeholder="Débit, raccords…" />
          </label>
          {erreur && <p className="field-error" role="alert">{erreur}</p>}
          <div className="materiel-actions">
            <button className="btn-primary small" onClick={save}><Save size={13}/> Sauver</button>
            <button className="btn-icon danger" onClick={onDelete} aria-label={`Supprimer ${item.nom}`} title={`Supprimer ${item.nom}`}><Trash2 size={13} aria-hidden="true"/></button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Verdict de chaque matériel en service, planche par planche et cuve par cuve. */
function ControlePlanches({ planches, materiel, raccordements }) {
  const lignes = planches.flatMap(planche => {
    const branches = materiel.filter(m => m.actif !== false && m.plancheIds?.includes(planche.id))
    const cuves = raccordements.filter(r => r.planche.id === planche.id)
    return branches.flatMap(m => (cuves.length
      ? cuves.map(r => ({ planche, m, cuve: r.cuve, controle: controlerMateriel(r.pression, m) }))
      : [{ planche, m, cuve: null, controle: null }]))
  })

  return (
    <div className="arrosage-pression">
      <h3>Contrôle du matériel par planche</h3>
      {lignes.length === 0
        ? <p className="panel-empty">Cochez les planches arrosées dans la fiche d&apos;un matériel pour les contrôler.</p>
        : (
          <table className="admin-table">
            <thead><tr><th>Planche</th><th>Matériel</th><th>Cuve</th><th>Verdict</th></tr></thead>
            <tbody>
              {lignes.map(({ planche, m, cuve, controle }) => (
                <tr key={`${planche.id}-${m.id}-${cuve?.id ?? 0}`}>
                  <td>{planche.nom}</td>
                  <td>{m.nom}</td>
                  <td>{cuve?.nom ?? '—'}</td>
                  <td className={controle?.alerte ? 'warn-text' : ''}>
                    {!controle && 'Planche raccordée à aucune cuve : rien à contrôler.'}
                    {controle?.alerte && <AlertTriangle size={13} aria-hidden="true" />} {controle?.explication}
                    {controle && !controle.explication && 'Pression suffisante, cuve pleine comme presque vide.'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      }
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
      <h2 className="page-title"><Droplets size={20}/> Gestion de l&apos;arrosage</h2>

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

      <ControlePlanches planches={planches} materiel={materiel} raccordements={raccordements} />

      <BesoinEau />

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
              planches={planches}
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
          <li>Le minimum de pression d'un matériel dépend de sa fiche fabricant : saisissez-le pour que le contrôle le compare.</li>
        </ul>
      </div>

      <RestrictionsEau />
    </div>
  )
}
