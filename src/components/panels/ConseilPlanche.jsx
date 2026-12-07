import { conseilPlanche } from '../../planches'
import { sourceDe } from '../../catalogue/catalogue'

const n = v => v.toLocaleString('fr-FR')
const volume = q => (q.minL === q.maxL ? `${n(q.minL)} L` : `${n(q.minL)} à ${n(q.maxL)} L`)

// Repères, quantités et alerte de largeur d'une planche (F1.8), calculés à la saisie
export default function ConseilPlanche(saisie) {
  const c = conseilPlanche(saisie)
  return (
    <div className="conseil-planche">
      {c.alerteLargeur && <p className="field-error" role="status">{c.alerteLargeur}</p>}
      {c.reperes.map(t => <p key={t} className="editor-hint">{t}</p>)}
      <p className="editor-hint">{c.allees}</p>
      {c.quantites.length > 0 && (
        <>
          <span className="editor-sublabel">Quantités à prévoir</span>
          <ul>
            {c.quantites.map(q => (
              <li key={q.cle}>
                {q.libelle} : <strong>{volume(q)}</strong>
                {q.parts && <> ({q.parts.map(p => `${n(p.litres)} L de ${p.libelle}`).join(', ')})</>}
              </li>
            ))}
          </ul>
        </>
      )}
      {c.manque && <p className="editor-hint">{c.manque}</p>}
      <p className="editor-hint">Sources : {[...new Set([...c.sources, ...c.quantites.map(q => q.source)])].map(id => sourceDe(id).court).join(' ; ')}.</p>
    </div>
  )
}
