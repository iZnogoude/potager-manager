import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'
import { UNITES, bilanRecoltes } from '../../journal'

// ─── Bilan des récoltes par culture et par saison (CDC F1.10, #14) ───────────

const totaux = t => Object.keys(UNITES).filter(u => t[u])
  .map(u => `${String(t[u]).replace('.', ',')} ${UNITES[u]}`).join(' et ')

export default function RecoltesPage() {
  const donnees = useLiveQuery(async () => ({
    journal: await db.journal.toArray(),
    plantes: await db.plantes.toArray(),
  }), [])

  if (!donnees) return <p className="muted">Chargement…</p>
  const nom = id => donnees.plantes.find(p => p.id === id)?.nom ?? 'plante supprimée'
  const bilan = bilanRecoltes(donnees.journal)

  return (
    <div className="page-calendrier">
      <h2>Récoltes</h2>
      {bilan.length === 0 && (
        <p className="panel-empty">Aucune récolte notée. Notez-les dans l&apos;onglet « journal » d&apos;une planche.</p>
      )}
      {bilan.map(({ saison, cultures }) => (
        <section key={saison}>
          <h3>Saison {saison}</h3>
          <table className="table-recoltes">
            <thead>
              <tr><th scope="col">Culture</th><th scope="col">Total récolté</th><th scope="col">Récoltes notées</th></tr>
            </thead>
            <tbody>
              {cultures.map(c => ({ ...c, nom: nom(c.planteId) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(c => (
                <tr key={c.planteId}>
                  <th scope="row">{c.nom}</th><td>{totaux(c.totaux)}</td><td>{c.recoltes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
