import { useId } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink } from 'lucide-react'
import { db } from '../../db/database'
import { NIVEAUX, sourceDe } from '../../catalogue/catalogue'
import { CATEGORIES, santeDeLaPlante, urlFiche } from '../../catalogue/ravageurs'

// ─── Fiches ravageurs, maladies et auxiliaires (CDC F1.9, #19) ────────────────
// Une fiche se déplie ; chaque méthode porte son niveau de preuve, la fiche cite la page lue.

function Methode({ methode }) {
  const niveau = NIVEAUX[methode.niveau]
  return (
    <li>
      <span className={`niveau-badge niveau-${methode.niveau}`} title={niveau.sens}>{niveau.libelle}</span>{' '}
      {methode.texte}
    </li>
  )
}

export function Fiche({ fiche, fiches, plantes, contre }) {
  const auxiliaire = fiche.categorie === 'auxiliaire'
  const noms = (fiche.planteIds ?? []).map(id => plantes.get(id)?.nom).filter(Boolean)
  const combat = (fiche.contre ?? []).map(c => fiches.find(f => f.cle === c)?.nom).filter(Boolean)
  const aides = fiches.filter(f => f.contre?.includes(fiche.cle)).map(f => f.nom)
  const source = sourceDe(fiche.source)
  return (
    <details className="fiche-sante">
      <summary>
        <span className="fiche-sante-nom">{fiche.nom}</span>{' '}
        <span className={`categorie-badge categorie-${fiche.categorie}`}>{CATEGORIES[fiche.categorie]}</span>
        {contre && <span className="muted small"> contre : {contre.join(', ')}</span>}
      </summary>
      <div className="fiche-sante-corps">
        {fiche.latin && <p className="small muted"><em>{fiche.latin}</em></p>}
        {noms.length > 0 && <p className="small">Plantes touchées : {noms.join(', ')}</p>}
        {fiche.hotes && <p className="small muted">{fiche.hotes}</p>}
        {auxiliaire && <p className="small">{fiche.mange}</p>}
        {auxiliaire && combat.length > 0 && <p className="small">Combat : {combat.join(', ')}</p>}
        <p className="fiche-sante-rubrique">Reconnaître</p>
        <ul className="small">{fiche.reconnaitre.map(r => <li key={r}>{r}</li>)}</ul>
        {fiche.favorise && <p className="small">Ce qui le favorise : {fiche.favorise}</p>}
        <p className="fiche-sante-rubrique">{auxiliaire ? 'L’accueillir' : 'Protéger sans pesticide'}</p>
        {fiche.methodes.length > 0
          ? <ul className="small fiche-sante-methodes">{fiche.methodes.map(m => <Methode key={m.texte} methode={m} />)}</ul>
          : <p className="small muted">{fiche.sansMethode}</p>}
        {!auxiliaire && aides.length > 0 && <p className="small">Auxiliaires : {aides.join(', ')}</p>}
        {fiche.remarque && <p className="small muted">{fiche.remarque}</p>}
        {source && (
          <p className="small muted">
            Source : {source.court} ({NIVEAUX[source.niveau].libelle.toLowerCase()}) —{' '}
            <a href={urlFiche(fiche)} target="_blank" rel="noopener noreferrer">
              fiche d’origine<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> pour {fiche.nom} (s’ouvre dans un nouvel onglet)</span>
            </a>
          </p>
        )}
      </div>
    </details>
  )
}

/** Titre et liste de fiches ; `vide` s'affiche quand il n'y en a pas. */
export function Groupe({ titre, niveau: Titre = 'h3', entrees, fiches, plantes, vide }) {
  const id = useId()
  if (!entrees.length && !vide) return null
  return (
    <section className="groupe-sante" aria-labelledby={id}>
      <Titre id={id}>{titre}</Titre>
      {entrees.length === 0 && <p className="panel-empty">{vide}</p>}
      {entrees.map(({ fiche, contre }) => (
        <Fiche key={fiche.cle} fiche={fiche} contre={contre} fiches={fiches} plantes={plantes} />
      ))}
    </section>
  )
}

/** Depuis une plante : ce qui la menace et les auxiliaires qui l'aident. */
export default function SantePlante({ planteId, niveau }) {
  const fiches = useLiveQuery(() => db.ravageurs.toArray(), [])
  const plantes = useLiveQuery(() => db.plantes.toArray(), [])
  if (!fiches || !plantes) return <p className="muted">Chargement…</p>
  const parId = new Map(plantes.map(p => [p.id, p]))
  const { menaces, largeSpectre, auxiliaires } = santeDeLaPlante(planteId, fiches)
  const commun = { fiches, plantes: parId, niveau }
  return (
    <>
      <Groupe {...commun} titre="Ce qui peut l’attaquer" entrees={menaces.map(fiche => ({ fiche }))}
        vide="Aucune fiche ne cite cette plante. Cela ne veut pas dire qu’elle ne risque rien." />
      <Groupe {...commun} titre="S’attaquent à beaucoup de cultures" entrees={largeSpectre.map(fiche => ({ fiche }))} />
      <Groupe {...commun} titre="Auxiliaires qui l’aident" entrees={auxiliaires} />
    </>
  )
}
