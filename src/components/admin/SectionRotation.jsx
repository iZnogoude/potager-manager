import { useLiveQuery } from 'dexie-react-hooks'
import { CYCLES, lireCycle, enregistrerCycle } from '../../rotation'
import { sourceDe } from '../../catalogue/catalogue'

// Durée du cycle utilisée par l'alerte de rotation (#16)
export default function SectionRotation() {
  const cycle = useLiveQuery(lireCycle)
  if (cycle === undefined) return null
  return (
    <section className="section-gel" aria-labelledby="titre-rotation">
      <h3 id="titre-rotation">Rotation des cultures</h3>
      <div className="admin-fields">
        <p className="muted small">
          Une famille de légumes ne devrait pas revenir sur la même planche avant la fin du cycle.
          La {sourceDe('rhs-rotation').court.split(',')[0]} propose des cycles de 3 ou 4 ans.
        </p>
        <label>Cycle de rotation
          <select value={cycle} onChange={e => enregistrerCycle(Number(e.target.value))}>
            {CYCLES.map(n => <option key={n} value={n}>{n} ans</option>)}
          </select>
        </label>
      </div>
    </section>
  )
}
