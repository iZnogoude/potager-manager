import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink } from 'lucide-react'
import { db } from '../../db/database'
import { sourceDe, NIVEAUX, NIVEAU_NON_SOURCE } from '../../catalogue/catalogue'
import { MECANISMES, RELATIONS, formulation, trierAssociations } from '../../catalogue/associations'

// ─── Onglet Associations : consultation filtrable par plante (CDC F1.4, #10) ───
// Chaque association montre sa relation, son niveau de preuve, son mécanisme et sa
// source. Une tradition est toujours formulée comme telle (voir `formulation`).

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')
const RELATIONS_ANCIENNES = { bonne: 'favorable', mauvaise: 'defavorable' }

function noms(ids, parId, ancien) {
  const liste = (ids ?? []).map(id => parId.get(id)?.nom).filter(Boolean)
  if (!liste.length && ancien) liste.push(ancien)
  return liste.join(', ') || 'plante supprimée'
}

function FicheAssociation({ a, parId }) {
  const relation = a.relation ?? RELATIONS_ANCIENNES[a.type]
  const niveau = a.niveau ? NIVEAUX[a.niveau] : NIVEAU_NON_SOURCE
  const source = a.source ? sourceDe(a.source) : null
  return (
    <article className="fiche-association">
      <h4>{noms(a.plantes1Ids, parId, a.plante1)} <span aria-hidden="true">×</span><span className="sr-only">avec</span> {noms(a.plantes2Ids, parId, a.plante2)}</h4>
      <p className="badges-association">
        {relation && <span className={`relation-badge relation-${relation}`}>{RELATIONS[relation]}</span>}
        <span data-testid="niveau" className={`niveau-badge niveau-${a.niveau ?? 'non-source'}`} title={niveau.sens}>{niveau.libelle}</span>
      </p>
      <p>{formulation(a)}</p>
      {a.constat && <p className="small">Ce que montre la source : {a.constat}</p>}
      {a.mythe && <p className="small warn-text">Mythe : {a.mythe.charAt(0).toLowerCase() + a.mythe.slice(1)}</p>}
      {a.niveau && (
        <p className="small muted">Mécanisme : {a.mecanisme ? MECANISMES[a.mecanisme] : 'non précisé par la source'}</p>
      )}
      {a.note && <p className="small muted">{a.note}</p>}
      {source && (
        <p className="small muted">
          Source : {source.court}{source.annee && !source.court.includes(source.annee) ? `, ${source.annee}` : ''} —{' '}
          <a href={source.url} target="_blank" rel="noopener noreferrer">
            {source.titre}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
          </a>
        </p>
      )}
    </article>
  )
}

export default function TabAssociations() {
  const associations = useLiveQuery(() => db.associations.toArray(), [])
  const plantes = useLiveQuery(() => db.plantes.toArray(), [])
  const [planteId, setPlanteId] = useState('')

  if (!associations || !plantes) return <div className="admin-tab-content"><p className="muted">Chargement…</p></div>

  const parId = new Map(plantes.map(p => [p.id, p]))
  const citees = new Set(associations.flatMap(a => a.planteIds ?? []))
  const options = plantes.filter(p => citees.has(p.id)).sort(parNom)
  const choisie = planteId ? parId.get(Number(planteId)) : null
  const visibles = trierAssociations(choisie ? associations.filter(a => a.planteIds?.includes(choisie.id)) : associations)
  const n = visibles.length

  return (
    <div className="admin-tab-content">
      <h3>Associations de plantes</h3>
      <p className="muted small">
        Bonnes et mauvaises associations, plantes compagnes et répulsives, avec leur niveau de
        preuve et leur source. Les études passent en premier. La plupart des tableaux « bons
        et mauvais voisins » qui circulent (dont celui de Gertrud Franck, 1980) relèvent de la
        tradition : observations de jardiniers, non démontrées par des essais.
      </p>
      <div className="field-row">
        <label>Filtrer par plante
          <select value={planteId} onChange={e => setPlanteId(e.target.value)}>
            <option value="">Toutes les plantes</option>
            {options.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
      </div>
      <p className="small" role="status">
        {n} association{n > 1 ? 's' : ''}{choisie ? ` pour ${choisie.nom}` : ''}
      </p>
      <div className="liste-associations">
        {visibles.map(a => <FicheAssociation key={a.id} a={a} parId={parId} />)}
      </div>
      {n === 0 && <p className="panel-empty">Aucune association pour cette plante.</p>}
    </div>
  )
}
