import { ExternalLink } from 'lucide-react'
import SOURCES from '../../data/sources.json'
import RESEAU from '../../data/destinations-reseau.json'
import { catalogue } from '../../catalogue/catalogue'

// ─── Sources et crédits, partie de l'écran « À propos » (CDC §5 ; #9, #39) ─────
// Les liens s'ouvrent seulement au clic, dans un nouvel onglet, sans transmettre la page
// d'origine (docs/reseau.md, « Liens vers les sources »).
export default function TabSources() {
  const { refusees } = catalogue()
  return (
    <div className="admin-tab-content">
      <h3>Sources et crédits</h3>
      <p className="muted small">
        Chaque donnée de jardinage de l&apos;application porte sa source et un niveau de preuve.
        Une valeur absente des sources n&apos;est jamais devinée : la fiche affiche « non
        renseigné ». Pour corriger une donnée, ouvrez une demande sur le dépôt du projet
        (fichiers <code>src/data/plantes.json</code> et <code>src/data/sources.json</code>).
      </p>

      <h4>Niveaux de preuve</h4>
      <dl className="niveaux-preuve">
        {Object.entries(SOURCES.niveaux).map(([id, n]) => (
          <div key={id}>
            <dt><span className={`niveau-badge niveau-${id}`}>{n.libelle}</span></dt>
            <dd className="small">{n.sens}</dd>
          </div>
        ))}
      </dl>

      <h4>Sources des données de jardinage</h4>
      <ul className="liste-sources">
        {SOURCES.sources.map(s => (
          <li key={s.id}>
            <h5>{s.titre}</h5>
            <p className="small">
              {s.auteur}{s.annee ? `, ${s.annee}` : ''}.{' '}
              <span className={`niveau-badge niveau-${s.niveau}`}>{SOURCES.niveaux[s.niveau].libelle}</span>
            </p>
            <p className="small muted">Utilisée pour : {s.utiliseePour}</p>
            <p className="small muted">Droits : {s.droits}</p>
            <p className="small">
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.url}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
              </a>
              <span className="muted"> — consultée le {new Date(s.consulteLe).toLocaleDateString('fr-FR')}</span>
            </p>
          </li>
        ))}
      </ul>

      <h4>Données en ligne (fonctions facultatives)</h4>
      <p className="muted small">
        Ces services ne sont appelés que si vous activez la fonction correspondante. Leurs données
        exigent un crédit, affiché aussi près des résultats.
      </p>
      <ul className="liste-sources">
        {RESEAU.destinations.filter(d => d.statut === 'actif' && d.credit).map(d => (
          <li key={d.id}>
            <h5>{d.fonction}</h5>
            <p className="small">
              <a href={d.credit.url} target="_blank" rel="noopener noreferrer">
                {d.credit.texte}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
              </a>
              {' '}— licence{' '}
              <a href={d.credit.licenceUrl} target="_blank" rel="noopener noreferrer">
                {d.credit.licence}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
              </a>
            </p>
          </li>
        ))}
      </ul>

      {refusees.length > 0 && (
        <div className="sauvegarde-confirmation" role="status">
          <p className="warn-text small">
            {refusees.length} fiche{refusees.length > 1 ? 's' : ''} du catalogue refusée{refusees.length > 1 ? 's' : ''} au chargement (valeur sans source) :
            {' '}{refusees.map(r => `${r.cle ?? '?'} (${r.raisons.join(', ')})`).join(' ; ')}
          </p>
        </div>
      )}
    </div>
  )
}
