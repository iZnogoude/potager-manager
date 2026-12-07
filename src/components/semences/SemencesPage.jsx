import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2, Plus } from 'lucide-react'
import { db } from '../../db/database'
import { UNITES_SEMENCE, SOURCE_CONSERVATION, dureeConservation, etatSemence, lireSemence } from '../../semences'
import { sourceDe } from '../../catalogue/catalogue'

// ─── Grainothèque : stock de semences et péremption (CDC F2.7, #35) ──────────

const VIDE = { planteId: '', variete: '', provenance: '', annee: '', quantite: '', unite: 'graines' }

export default function SemencesPage() {
  const donnees = useLiveQuery(async () => ({
    semences: await db.semences.toArray(),
    plantes: await db.plantes.toArray(),
  }), [])
  const [saisie, setSaisie] = useState(VIDE)
  const [erreur, setErreur] = useState('')

  if (!donnees) return <p className="muted">Chargement…</p>
  const parId = new Map(donnees.plantes.map(p => [p.id, p]))
  const nom = id => parId.get(id)?.nom ?? 'plante supprimée'
  const champ = cle => ({ value: saisie[cle], onChange: e => setSaisie(s => ({ ...s, [cle]: e.target.value })) })

  async function ajouter(e) {
    e.preventDefault()
    const r = lireSemence(saisie)
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await db.semences.add(r.valeur)
    setSaisie(VIDE)
  }

  const lots = [...donnees.semences].sort((a, b) =>
    nom(a.planteId).localeCompare(nom(b.planteId), 'fr') || (a.annee ?? 0) - (b.annee ?? 0))
  const choix = donnees.plantes.filter(p => !p.retiree).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const source = sourceDe(SOURCE_CONSERVATION)

  return (
    <div className="page-calendrier">
      <h2>Grainothèque</h2>

      <form className="form-semence" onSubmit={ajouter} aria-label="Ajouter des semences">
        <label>Plante
          <select {...champ('planteId')}>
            <option value="">— Choisir</option>
            {choix.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
        <label>Variété<input {...champ('variete')} /></label>
        <label>Provenance<input {...champ('provenance')} placeholder="achat, échange, récolte…" /></label>
        <label>Année des graines<input type="number" {...champ('annee')} /></label>
        <label>Quantité<input type="number" {...champ('quantite')} /></label>
        <label>Unité
          <select {...champ('unite')}>
            {Object.entries(UNITES_SEMENCE).map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
          </select>
        </label>
        <button type="submit" className="btn-primary small"><Plus size={13} aria-hidden="true"/> Ajouter</button>
      </form>
      {erreur && <p className="field-error">{erreur}</p>}

      {lots.length === 0
        ? <p className="panel-empty">Aucune semence notée.</p>
        : (
          <table className="table-recoltes">
            <thead>
              <tr>
                <th scope="col">Plante</th><th scope="col">Variété</th><th scope="col">Provenance</th>
                <th scope="col">Année</th><th scope="col">Quantité</th><th scope="col">Conservation</th><th scope="col">Retirer</th>
              </tr>
            </thead>
            <tbody>
              {lots.map(lot => {
                const plante = parId.get(lot.planteId)
                const etat = etatSemence(lot, plante)
                const duree = dureeConservation(plante)
                const libelle = `${nom(lot.planteId)}${lot.variete ? ` ${lot.variete}` : ''}`
                return (
                  <tr key={lot.id}>
                    <th scope="row">{nom(lot.planteId)}</th>
                    <td>{lot.variete || '—'}</td>
                    <td>{lot.provenance || '—'}</td>
                    <td>{lot.annee ?? '—'}</td>
                    <td>{lot.quantite === null ? '—' : `${lot.quantite.toLocaleString('fr-FR')} ${UNITES_SEMENCE[lot.unite]}`}</td>
                    <td>
                      {etat
                        ? <span className={`semence-${etat.niveau}`}>{etat.message}</span>
                        : <span className="muted">{!duree ? 'durée non renseignée' : !lot.annee ? 'année non renseignée' : `environ ${duree} an${duree > 1 ? 's' : ''}`}</span>}
                    </td>
                    <td>
                      <button className="btn-icon danger" aria-label={`Retirer ${libelle}`} title="Retirer"
                        onClick={() => db.semences.delete(lot.id)}><Trash2 size={13} aria-hidden="true"/></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}

      <p className="small muted">
        Durées de conservation : {source.court} (recommandation d&apos;un organisme de référence), pour des
        graines bien sèches gardées au froid dans un récipient étanche. Ailleurs, elles durent moins.
      </p>
    </div>
  )
}
