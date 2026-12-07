import { useLiveQuery } from 'dexie-react-hooks'
import { conseilsSol, diagnosticPourZone } from '../../sol'
import { TYPES_PLANCHE } from '../../planches'
import { sourceDe, niveauDe } from '../../catalogue/catalogue'

/** Lien vers une source, précédé de son niveau de preuve. */
export function Cite({ id }) {
  const s = sourceDe(id)
  const niveau = niveauDe(id)
  if (!s) return null
  return (
    <span className="cite">
      <span className={`niveau-badge niveau-${s.niveau}`} title={niveau?.sens}>{niveau?.libelle}</span>{' '}
      <a href={s.url} target="_blank" rel="noreferrer">{s.court}</a>
    </span>
  )
}

const dateFr = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR')
const libelleType = cle => TYPES_PLANCHE.find(t => t.cle === cle)?.libelle.toLowerCase()

// Ce que le diagnostic du sol dit du choix de planche (F1.12 → F1.8), dans l'éditeur de
// planche : diagnostic le plus récent de la zone de la planche, sinon du terrain entier.
export default function ConseilSol({ zone, type }) {
  const diag = useLiveQuery(() => diagnosticPourZone(zone ?? null).then(d => d ?? false), [zone])
  if (diag === undefined) return null
  if (!diag) {
    return <p className="editor-hint">Aucun diagnostic du sol pour cette zone : la page « Diagnostic du sol » guide les tests (texture, pH, drainage).</p>
  }
  const conseils = conseilsSol(diag)
  const bac = conseils.find(c => c.typePlanche === 'bac')
  return (
    <div className="conseil-sol">
      <span className="editor-sublabel">
        Sol (diagnostic du {dateFr(diag.date)}, {diag.zone === null || diag.zone === undefined ? 'terrain entier' : `zone ${diag.zone}`})
      </span>
      {conseils.length === 0 && <p className="editor-hint">Le diagnostic ne donne aucun conseil particulier pour les planches.</p>}
      {bac && type && type !== 'bac' && (
        <p className="field-error" role="status">Le diagnostic du sol conseille plutôt un bac surélevé que : {libelleType(type)}.</p>
      )}
      <ul>
        {conseils.map(c => <li key={c.cle} className="small">{c.texte} <Cite id={c.source} /></li>)}
      </ul>
    </div>
  )
}
