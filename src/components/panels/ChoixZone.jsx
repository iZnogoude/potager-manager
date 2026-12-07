import { ZONES, libelleZone } from '../../zones'

// Zone permacole d'un élément du plan, selon la fréquence de visite (F2.6)
export default function ChoixZone({ valeur, onChange }) {
  return (
    <label>Zone (fréquence de visite)
      <select value={valeur ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">— Non attribuée</option>
        {ZONES.map(z => <option key={z.numero} value={z.numero}>{z.numero} — {z.frequence}</option>)}
      </select>
      {libelleZone(valeur) && <small className="editor-hint">{libelleZone(valeur)}</small>}
    </label>
  )
}
