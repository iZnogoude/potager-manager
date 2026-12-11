import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  chercherCommunes, obtenirProjections, enregistrerProjections, lireProjections,
  ATTRIBUTION_PROJECTIONS as A, HOTE_PROJECTIONS, LETTRES_MIN_COMMUNE,
} from '../../climat'

// ─── Projections de jours très chauds, à part de l'historique (F2.5, #29) ─────

// Département tiré du code INSEE : 3 chiffres outre-mer, 2 caractères sinon.
const departement = code => code.slice(0, /^9[78]/.test(code) ? 3 : 2)

// Seuils du « jour très chaud » selon le territoire (fiche du jeu, lue le 2026-12-11).
function seuil(code) {
  const d = departement(code)
  if (['971', '972', '977', '978'].includes(d)) return 'à plus de 33 °C'
  return d === '987' || d === '988' ? 'à 32 °C ou plus' : 'à 35 °C ou plus'
}

const jours = v => (v === null ? '—' : String(v).replace('.', ','))

function Resultats({ projections }) {
  const { commune, reference, horizons, obtenuLe } = projections
  const hexagone = !/^9[78]/.test(commune.code)
  return (
    <>
      <table className="table-creation table-climat">
        <caption>Projections : jours {seuil(commune.code)} par an à {commune.nom} ({departement(commune.code)})</caption>
        <thead>
          <tr>
            <th scope="col">Période</th>
            <th scope="col">Fourchette basse</th>
            <th scope="col">Médiane</th>
            <th scope="col">Fourchette haute</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Référence{hexagone ? ' (1976-2005)' : ' (climat récent)'}</th>
            <td>—</td><td>{jours(reference)}</td><td>—</td>
          </tr>
          {horizons.map(h => (
            <tr key={h.annee}>
              <th scope="row">Horizon {h.annee}</th>
              <td>{jours(h.basse)}</td><td>{jours(h.mediane)}</td><td>{jours(h.haute)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">
        Ce sont des projections, pas des observations : horizons de la trajectoire de réchauffement de référence
        pour l&apos;adaptation (TRACC). Le producteur signale cet indicateur « en cours de revue ». Ne le comparez
        pas directement aux jours chauds de l&apos;historique ci-dessus : la source et la période diffèrent.
        Obtenu le {new Date(obtenuLe).toLocaleDateString('fr-FR')}.
      </p>
      <p className="small muted">
        <a href={A.url} target="_blank" rel="noopener noreferrer">{A.texte}</a>, licence{' '}
        <a href={A.licenceUrl} target="_blank" rel="noopener noreferrer">{A.licence}</a>.
      </p>
    </>
  )
}

export default function Projections({ active, telecharger }) {
  const gardees = useLiveQuery(lireProjections, [], null)
  const [nom, setNom] = useState('')
  const [communes, setCommunes] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  async function executer(action) {
    setErreur('')
    setEnCours(true)
    try {
      await action()
    } catch (e) {
      setErreur(`Projections indisponibles : ${e.message}`)
    } finally {
      setEnCours(false)
    }
  }

  const chercher = e => {
    e.preventDefault()
    executer(async () => setCommunes(await chercherCommunes(nom, { telecharger })))
  }
  const choisir = commune => executer(async () => {
    await enregistrerProjections(await obtenirProjections(commune, { telecharger }))
    setCommunes(null)
  })

  const possible = active && !enCours && nom.trim().length >= LETTRES_MIN_COMMUNE

  return (
    <section aria-labelledby="climat-projections">
      <h3 id="climat-projections">Projections : jours très chauds à venir</h3>
      <div className="info-badge small">
        <p><strong>Ce qui part sur le réseau</strong> (après l&apos;autorisation ci-dessus) :</p>
        <ul>
          <li>Destinataire : data.gouv.fr, <code>{HOTE_PROJECTIONS}</code></li>
          <li>Le nom de commune saisi, puis le code de la commune choisie. Aucune coordonnée.</li>
          <li>Comme pour toute page web : votre adresse IP et le nom de votre navigateur</li>
        </ul>
      </div>
      <form onSubmit={chercher} className="admin-actions">
        <label className="small">
          Nom de la commune{' '}
          <input type="text" value={nom} onChange={e => setNom(e.target.value)} />
        </label>
        <button type="submit" className="btn-secondary small" disabled={!possible}>Chercher la commune</button>
      </form>
      {enCours && <p className="small" role="status">Interrogation de data.gouv.fr…</p>}
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      {communes?.length === 0 && <p className="small" role="status">Aucune commune trouvée. Vérifiez l&apos;orthographe, accents et traits d&apos;union compris.</p>}
      {communes?.length > 0 && (
        <ul className="admin-actions" aria-label="Communes trouvées">
          {communes.map(c => (
            <li key={c.code}>
              <button type="button" className="btn-secondary small" onClick={() => choisir(c)} disabled={!active || enCours}>
                {c.nom} ({departement(c.code)})
              </button>
            </li>
          ))}
        </ul>
      )}
      {communes?.length === 20 && <p className="small muted">20 communes affichées au plus : précisez le nom.</p>}
      {gardees && <Resultats projections={gardees} />}
    </section>
  )
}
