import { ExternalLink } from 'lucide-react'
import { NIVEAUX, sourceDe } from '../../catalogue/catalogue'
import { RUBRIQUES, urlValeur, formaterPlage } from '../../catalogue/fruitiers'

// ─── Fiche d'un fruitier ou d'une vivace (CDC F2.9, #36) ──────────────────────
// Chaque valeur porte son niveau de preuve et renvoie à la page lue ; un avis qui
// contredit les autres est marqué « Avis divergent ».

function Valeur({ fiche, valeur }) {
  const source = sourceDe(valeur.source)
  const niveau = NIVEAUX[source.niveau]
  return (
    <li>
      <span className={`niveau-badge niveau-${source.niveau}`} title={niveau.sens}>{niveau.libelle}</span>{' '}
      {valeur.divergent && <><span className="badge-divergent">Avis divergent</span>{' '}</>}
      {valeur.texte}{' '}
      <span className="muted">
        (<a href={urlValeur(fiche, valeur)} target="_blank" rel="noopener noreferrer">
          {source.court}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s’ouvre dans un nouvel onglet)</span>
        </a>)
      </span>
    </li>
  )
}

function PorteGreffes({ fiche }) {
  const source = sourceDe(fiche.porteGreffes[0].source)
  const rangs = fiche.porteGreffes.some(p => p.entreRangsM)
  return (
    <>
      <p className="fiche-sante-rubrique">Espacement selon le porte-greffe</p>
      <div className="table-defilante" role="region" aria-label={`Porte-greffes de ${fiche.nom}`} tabIndex={0}>
      <table className="table-creation table-porte-greffes">
        <caption className="sr-only">Porte-greffes de {fiche.nom}</caption>
        <thead>
          <tr>
            <th scope="col">Porte-greffe</th><th scope="col">Vigueur</th><th scope="col">Hauteur adulte</th>
            <th scope="col">Entre arbres</th>{rangs && <th scope="col">Entre rangs</th>}<th scope="col">Premiers fruits</th>
          </tr>
        </thead>
        <tbody>
          {fiche.porteGreffes.map(p => (
            <tr key={p.nom}>
              <th scope="row">{p.nom}</th>
              <td>{p.vigueur}</td>
              <td>{formaterPlage(p.hauteurM)}</td>
              <td>{formaterPlage(p.entreArbresM)}</td>
              {rangs && <td>{p.entreRangsM ? formaterPlage(p.entreRangsM) : '—'}</td>}
              <td>{p.miseAFruitAns ? formaterPlage(p.miseAFruitAns, 'ans') : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <p className="small muted">
        <span className={`niveau-badge niveau-${source.niveau}`}>{NIVEAUX[source.niveau].libelle}</span>{' '}
        Le porte-greffe, indiqué par le pépiniériste, fixe la taille adulte de l’arbre.{' '}
        (<a href={urlValeur(fiche, fiche.porteGreffes[0])} target="_blank" rel="noopener noreferrer">
          {source.court}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s’ouvre dans un nouvel onglet)</span>
        </a>)
      </p>
    </>
  )
}

export default function FicheFruitier({ fiche, ouverte = false, titre }) {
  return (
    <details className="fiche-sante" open={ouverte}>
      <summary><span className="fiche-sante-nom">{titre ?? fiche.nom}</span></summary>
      <div className="fiche-sante-corps">
        {Object.entries(RUBRIQUES).map(([cle, libelle]) => (
          <div key={cle}>
            {(fiche[cle]?.length > 0 || cle !== 'aSavoir') && <p className="fiche-sante-rubrique">{libelle}</p>}
            {fiche[cle]?.length > 0
              ? <ul className="small fiche-sante-methodes">{fiche[cle].map(v => <Valeur key={v.texte} fiche={fiche} valeur={v} />)}</ul>
              : cle !== 'aSavoir' && <p className="small muted">Non renseigné dans les sources lues.</p>}
            {cle === 'espacement' && fiche.porteGreffes && <PorteGreffes fiche={fiche} />}
          </div>
        ))}
        {fiche.lacunes?.length > 0 && (
          <>
            <p className="fiche-sante-rubrique">Lacunes</p>
            <ul className="small muted">{fiche.lacunes.map(l => <li key={l}>{l}</li>)}</ul>
          </>
        )}
      </div>
    </details>
  )
}
