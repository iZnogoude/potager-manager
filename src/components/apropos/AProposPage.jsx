import { ExternalLink } from 'lucide-react'
import { dependances, depot, version, texteLicence } from 'virtual:licences'
import SOURCES from '../../data/sources.json'
import TabSources from './TabSources'

// ─── À propos : licences et crédits (CDC §5 Licences, #39) ───────────────────
// Tout est embarqué dans l'application (lisible hors ligne) ; les liens ne s'ouvrent qu'au clic.
export default function AProposPage() {
  return (
    <div className="page-calendrier page-apropos">
      <h2>À propos</h2>

      <section>
        <h3>Potager Manager {version}</h3>
        <p className="small">
          Logiciel libre sous licence GNU AGPL-3.0 : vous pouvez l&apos;utiliser, l&apos;étudier, le
          modifier et le partager. Toute version modifiée, même hébergée en ligne, doit publier son code.
          Il est fourni sans aucune garantie.
        </p>
        <p className="small">
          Code source :{' '}
          <a href={depot} target="_blank" rel="noopener noreferrer">
            {depot}<ExternalLink size={11} aria-hidden="true"/><span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
          </a>
        </p>
        <details>
          <summary>Texte complet de la licence AGPL-3.0</summary>
          <pre className="texte-licence">{texteLicence}</pre>
        </details>
      </section>

      <section>
        <h3>Bibliothèques et polices livrées</h3>
        <ul className="liste-licences">
          {dependances.map(d => (
            <li key={d.nom}>
              <details>
                <summary>{d.nom}{d.version && ` ${d.version}`} — {d.licence}</summary>
                <pre className="texte-licence">{d.texte}</pre>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3>Licence des données de jardinage</h3>
        <p className="small">
          {SOURCES.licenceDonnees ?? 'À décider : la licence du catalogue, des associations et des fiches n’est pas encore tranchée.'}
        </p>
      </section>

      <TabSources />
    </div>
  )
}
