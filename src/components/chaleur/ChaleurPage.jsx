import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'
import { THEMES_CHALEUR, CONSEILS_CHALEUR, LACUNES_CHALEUR, toleranceDe } from '../../chaleur'
import { sourceDe, NIVEAUX } from '../../catalogue/catalogue'

// ─── Chaleur et sécheresse : conseils sourcés et tolérance par plante (F1.13, #25) ───

/** Niveau de preuve de l'affirmation elle-même (un mythe peut s'appuyer sur une étude). */
function Niveau({ niveau }) {
  const n = NIVEAUX[niveau]
  return <span className={`niveau-badge niveau-${niveau}`} title={n?.sens}>{n?.libelle}</span>
}

function Sources({ ids }) {
  return ids.map((id, i) => {
    const s = sourceDe(id)
    return s && <span key={id}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.court}</a></span>
  })
}

function Conseil({ c }) {
  return (
    <li>
      <Niveau niveau={c.niveau} /> {c.texte}
      {c.nuance && <span className="muted"> {c.nuance}</span>}
      <br /><span className="small">Sources : <Sources ids={c.sources} /></span>
    </li>
  )
}

function Tolerance({ t }) {
  if (!t) return <td><span className="muted">Lacune : aucune donnée sourcée.</span></td>
  return (
    <td>
      {t.seuilC
        ? <p className="small"><strong>Seuil : {t.seuilC.valeur} °C</strong> <Sources ids={[t.seuilC.source]} /></p>
        : <p className="small muted">Lacune : aucun seuil chiffré sourcé.</p>}
      <ul className="small">
        {t.valeurs.map(v => <li key={v.texte}><Niveau niveau={v.niveau} /> {v.texte} <Sources ids={[v.source]} /></li>)}
      </ul>
      {t.nuance && <p className="small muted">{t.nuance}</p>}
    </td>
  )
}

export default function ChaleurPage() {
  const plantes = useLiveQuery(() => db.plantes.toArray(), [], [])
  const visibles = plantes.filter(p => !p.retiree).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  return (
    <div className="calendrier-page page-chaleur">
      <h2>Chaleur et sécheresse</h2>
      <p className="muted small">
        Gestes de protection pendant les fortes chaleurs, chacun avec son niveau de preuve et ses
        sources. Les alertes canicule de la météo à venir s&apos;appuieront sur ces conseils.
      </p>

      {THEMES_CHALEUR.map(t => (
        <section key={t.cle} aria-labelledby={`chaleur-${t.cle}`}>
          <h3 id={`chaleur-${t.cle}`}>{t.titre}</h3>
          <ul className="conseils-chaleur">
            {CONSEILS_CHALEUR.filter(c => c.theme === t.cle).map(c => <Conseil key={c.cle} c={c} />)}
          </ul>
        </section>
      ))}

      <section aria-labelledby="chaleur-tolerance">
        <h3 id="chaleur-tolerance">Tolérance à la chaleur par plante</h3>
        <p className="muted small">Aucun seuil n&apos;est affiché sans source : une plante sans donnée est une lacune.</p>
        {visibles.length === 0
          ? <p className="panel-empty">Aucune plante dans le catalogue.</p>
          : (
            <table className="table-chaleur" aria-label="Tolérance à la chaleur par plante">
              <thead><tr><th scope="col">Plante</th><th scope="col">Tolérance</th></tr></thead>
              <tbody>
                {visibles.map(p => (
                  <tr key={p.id}>
                    <th scope="row">{p.nom}</th>
                    <Tolerance t={p.cle && p.origine !== 'jardinier' ? toleranceDe(p.cle) : null} />
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      <section aria-labelledby="chaleur-lacunes">
        <h3 id="chaleur-lacunes">Ce qui manque encore</h3>
        <ul className="small">{LACUNES_CHALEUR.map(l => <li key={l}>{l}</li>)}</ul>
      </section>
    </div>
  )
}
