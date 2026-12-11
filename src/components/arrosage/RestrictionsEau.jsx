import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting } from '../../db/database'
import { chercherCommunes, lireProjections, arrondirPosition, HOTE_PROJECTIONS, LETTRES_MIN_COMMUNE } from '../../climat'
import {
  obtenirRestrictions, enregistrerRestrictions, lireRestrictions, lireEauActive, activerEau,
  HOTE, ATTRIBUTION, NIVEAUX_GRAVITE, TYPES_EAU,
} from '../../eau/restrictions'

// ─── Restrictions d'eau de la commune, d'après VigiEau (F2.8, #31) ────────────

const departement = code => code.slice(0, /^9[78]/.test(code) ? 3 : 2)
const date = iso => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR') : null)
const Lien = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

function Zone({ zone }) {
  const { arrete } = zone
  return (
    <li className="info-badge small">
      <h4>{TYPES_EAU[zone.type] ?? zone.type} : {NIVEAUX_GRAVITE[zone.niveau] ?? zone.niveau ?? 'niveau non indiqué'}</h4>
      <p>
        Zone « {zone.nom} »
        {arrete?.debut && `, arrêté valable du ${date(arrete.debut)}${arrete.fin ? ` au ${date(arrete.fin)}` : ''}`}.
      </p>
      <p>
        {arrete?.url ? <Lien href={arrete.url}>Arrêté en vigueur (PDF)</Lien> : 'Arrêté non fourni par VigiEau.'}
        {arrete?.cadre && <>{' · '}<Lien href={arrete.cadre}>Arrêté-cadre (PDF)</Lien></>}
      </p>
      {zone.usages.length > 0 && (
        <details>
          <summary>Mesures publiées pour les particuliers ({zone.usages.length})</summary>
          <ul>
            {zone.usages.map((u, i) => <li key={i}><strong>{u.nom}</strong>{u.description && ` : ${u.description}`}</li>)}
          </ul>
        </details>
      )}
    </li>
  )
}

function Resultats({ restrictions }) {
  const { commune, zones, obtenuLe } = restrictions
  return (
    <>
      <h4>{commune.nom} ({departement(commune.code)}), consulté le {new Date(obtenuLe).toLocaleString('fr-FR')}</h4>
      {zones.length === 0
        ? <p className="small">VigiEau ne renvoie aucune zone d&apos;alerte pour cette demande. Vérifiez sur <Lien href={ATTRIBUTION.url}>vigieau.gouv.fr</Lien> ou en mairie.</p>
        : <ul className="liste-sources">{zones.map((z, i) => <Zone key={i} zone={z} />)}</ul>}
    </>
  )
}

export default function RestrictionsEau({ telecharger }) {
  const active = useLiveQuery(lireEauActive, [], null)
  const gardees = useLiveQuery(lireRestrictions, [], null)
  const terrain = useLiveQuery(() => getSetting('terrain'), [], null)
  // la commune déjà consultée, ici ou pour les projections du climat
  const connue = useLiveQuery(async () => (await lireRestrictions())?.commune ?? (await lireProjections())?.commune ?? null, [], null)
  const [nom, setNom] = useState('')
  const [communes, setCommunes] = useState(null)
  const [partagee, setPartagee] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  async function executer(action) {
    setErreur('')
    setEnCours(true)
    try {
      await action()
    } catch (e) {
      setErreur(`Restrictions indisponibles : ${e.message}`)
    } finally {
      setEnCours(false)
    }
  }

  const chercher = e => {
    e.preventDefault()
    setPartagee(null)
    executer(async () => setCommunes(await chercherCommunes(nom, { telecharger })))
  }

  const consulter = (commune, position) => executer(async () => {
    setPartagee(null)
    try {
      await enregistrerRestrictions(await obtenirRestrictions({ commune, position, telecharger }))
      setCommunes(null)
    } catch (e) {
      if (e.plusieursZones) setPartagee(commune)
      throw e
    }
  })

  const position = terrain && arrondirPosition(terrain) ? terrain : null
  const libre = active && !enCours

  return (
    <section aria-labelledby="restrictions-eau" className="arrosage-pression page-climat">
      <h3 id="restrictions-eau">Restrictions d&apos;eau de la commune</h3>
      <label className="toggle-label">
        <input type="checkbox" checked={active === true} onChange={e => activerEau(e.target.checked)} />
        Autoriser la consultation de VigiEau (service de l&apos;État)
      </label>
      <p className="small muted">Désactivée par défaut. Sans elle, l&apos;application reste complète.</p>
      <div className="info-badge small">
        <p><strong>Ce qui part sur le réseau</strong>, seulement quand vous le demandez :</p>
        <ul>
          <li>Le nom de commune saisi : data.gouv.fr, <code>{HOTE_PROJECTIONS}</code></li>
          <li>Le code de la commune choisie : VigiEau, <code>{HOTE}</code></li>
          <li>Comme pour toute page web : votre adresse IP et le nom de votre navigateur</li>
        </ul>
      </div>
      <form onSubmit={chercher} className="admin-actions">
        <label className="small">Nom de la commune{' '}<input type="text" value={nom} onChange={e => setNom(e.target.value)} /></label>
        <button type="submit" className="btn-secondary small" disabled={!libre || nom.trim().length < LETTRES_MIN_COMMUNE}>Chercher la commune</button>
        {connue && (
          <button type="button" className="btn-primary small" disabled={!libre} onClick={() => consulter(connue)}>
            Voir les restrictions à {connue.nom}
          </button>
        )}
      </form>
      {enCours && <p className="small" role="status">Consultation en cours…</p>}
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      {partagee && (position
        ? (
          <p className="small">
            <button type="button" className="btn-secondary small" disabled={!libre} onClick={() => consulter(partagee, position)}>
              Envoyer la position du terrain à VigiEau (précision d&apos;environ 100 m)
            </button>
          </p>
        )
        : <p className="small">Renseignez la position du terrain (Administration › Terrain) pour désigner la bonne zone.</p>)}
      {communes?.length === 0 && <p className="small" role="status">Aucune commune trouvée. Vérifiez l&apos;orthographe, accents et traits d&apos;union compris.</p>}
      {communes?.length > 0 && (
        <ul className="admin-actions" aria-label="Communes trouvées">
          {communes.map(c => (
            <li key={c.code}>
              <button type="button" className="btn-secondary small" disabled={!libre} onClick={() => consulter(c)}>{c.nom} ({departement(c.code)})</button>
            </li>
          ))}
        </ul>
      )}
      {gardees && <Resultats restrictions={gardees} />}
      <p className="small muted">
        L&apos;application ne dit pas si votre eau de pluie stockée est concernée : cela dépend de chaque arrêté, lisez-le.
      </p>
      <p className="small muted">
        <Lien href={ATTRIBUTION.url}>{ATTRIBUTION.texte}</Lien>, licence <Lien href={ATTRIBUTION.licenceUrl}>{ATTRIBUTION.licence}</Lien>.
      </p>
    </section>
  )
}
