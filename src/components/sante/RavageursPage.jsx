import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'
import SantePlante, { Groupe } from './FichesSante'

// ─── Page Ravageurs et auxiliaires (CDC F1.9, #19) ────────────────────────────

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')
const GROUPES = [['ravageur', 'Ravageurs'], ['maladie', 'Maladies'], ['auxiliaire', 'Auxiliaires']]

export default function RavageursPage() {
  const fiches = useLiveQuery(() => db.ravageurs.toArray(), [])
  const plantes = useLiveQuery(() => db.plantes.toArray(), [])
  const [planteId, setPlanteId] = useState('')

  if (!fiches || !plantes) return <div className="page-calendrier"><p className="muted">Chargement…</p></div>

  const parId = new Map(plantes.map(p => [p.id, p]))
  const choix = plantes.filter(p => !p.retiree).sort(parNom)

  return (
    <div className="page-calendrier page-sante">
      <h2>Ravageurs et auxiliaires</h2>
      <p className="muted small">
        Reconnaître ce qui attaque vos plantes et protéger sans pesticide. Chaque méthode porte
        son niveau de preuve ; chaque fiche renvoie à la page qui la fonde. Liste non exhaustive.
      </p>
      <div className="field-row">
        <label>Pour la plante
          <select value={planteId} onChange={e => setPlanteId(e.target.value)}>
            <option value="">Toutes les fiches</option>
            {choix.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
      </div>
      {planteId
        ? <SantePlante planteId={Number(planteId)} />
        : GROUPES.map(([categorie, titre]) => (
          <Groupe key={categorie} titre={titre} fiches={fiches} plantes={parId}
            entrees={fiches.filter(f => f.categorie === categorie).sort(parNom).map(fiche => ({ fiche }))} />
        ))}
    </div>
  )
}
