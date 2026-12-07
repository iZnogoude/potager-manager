import { useState } from 'react'
import { Wind, Trash2, Save } from 'lucide-react'
import { db } from '../../db/database'
import { BORNES, lireChamps } from '../../saisie'
import { DIRECTIONS, RAYON_DEFAUT_M, nomSecteur, decrireSecteur } from '../../zones'

const CHAMPS = {
  vent: [['direction', 'Le vent vient de']],
  ruissellement: [['direction', 'L’eau s’écoule vers']],
  soleil: [['lever', 'Lever du soleil'], ['coucher', 'Coucher du soleil']],
  gel: [],
}

// Éditeur d'un secteur observé sur le terrain (F2.6)
export default function SecteurEditor({ obj, onSave, onDelete }) {
  const [caps, setCaps] = useState({ direction: obj.direction ?? '', lever: obj.lever ?? '', coucher: obj.coucher ?? '' })
  const [rayon, setRayon] = useState(obj.rayonM ?? RAYON_DEFAUT_M)
  const [erreur, setErreur] = useState('')
  const champs = CHAMPS[obj.type] ?? []

  async function save() {
    const r = lireChamps({ rayonM: { texte: rayon, borne: BORNES.rayonSecteurM } })
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    const choisis = Object.fromEntries(champs.map(([nom]) => [nom, caps[nom] === '' ? null : Number(caps[nom])]))
    await db.secteurs.update(obj.id, { ...choisis, ...r.valeurs })
    onSave()
  }

  return (
    <div className="obj-editor">
      <div className="obj-editor-header">
        <Wind size={14} aria-hidden="true"/>
        <span className="obj-name-input-static">{nomSecteur(obj)}</span>
        <button className="btn-icon danger" onClick={onDelete} aria-label="Supprimer cet objet" title="Supprimer cet objet"><Trash2 size={13} aria-hidden="true"/></button>
      </div>
      <div className="editor-fields">
        <p className="editor-hint">{decrireSecteur(obj)}. Notez ce que vous observez sur place ; faites-le glisser sur le plan.</p>
        {champs.map(([nom, libelle]) => (
          <label key={nom}>{libelle}
            <select value={caps[nom]} onChange={e => setCaps(c => ({ ...c, [nom]: e.target.value }))}>
              <option value="">— À préciser</option>
              {DIRECTIONS.map(d => <option key={d.cap} value={d.cap}>{d.libelle}</option>)}
            </select>
          </label>
        ))}
        <label>{obj.type === 'gel' ? 'Rayon du creux (m)' : 'Taille sur le plan (m)'}
          <input type="number" step="0.5" value={rayon} onChange={e => setRayon(e.target.value)}/>
        </label>
      </div>
      {erreur && <p className="field-error">{erreur}</p>}
      <button className="btn-primary small" onClick={save}><Save size={13}/> Enregistrer</button>
    </div>
  )
}
