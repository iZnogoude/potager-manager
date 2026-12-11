import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting } from '../../db/database'
import { arrondirPosition } from '../../climat'
import { conseilsChaleur } from '../../chaleur'
import { formaterJourMois } from '../../gel'
import {
  obtenirPrevisions, enregistrerPrevisions, lirePrevisions, lireMeteoActive, activerMeteo,
  alertesMeteo, SEUILS, HOTE, JOURS, ATTRIBUTION,
} from '../../meteo'

// ─── Météo à venir : alertes de gel, de chaleur et de fortes pluies (F2.3, #30) ───

const virgule = n => (Number.isFinite(n) ? String(n).replace('.', ',') : '—')
const jourMois = date => formaterJourMois(date.slice(5))
const aujourdhui = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')

const TYPES = {
  gel: { titre: 'Gel', unite: '°C' },
  chaleur: { titre: 'Chaleur', unite: '°C' },
  pluie: { titre: 'Fortes pluies', unite: 'mm' },
}

/** Plantes cultivées cette saison dont le seuil de chaleur sourcé est atteint. */
function PlantesTouchees({ tmaxC, saison }) {
  const noms = useLiveQuery(async () => {
    const ids = new Set((await db.cultures.toArray()).filter(c => c.saison === saison).map(c => c.planteId))
    const plantes = (await db.plantes.toArray()).filter(p => ids.has(p.id) && p.cle && p.origine !== 'jardinier')
    return Object.fromEntries(plantes.map(p => [p.cle, p.nom]))
  }, [saison], {})
  const touchees = conseilsChaleur({ tmaxC, plantes: Object.keys(noms) }).plantes.filter(p => p.depasse)
  if (!touchees.length) return null
  return (
    <ul className="small">
      {touchees.map(p => <li key={p.cle}>{noms[p.cle]} : seuil de {virgule(p.seuilC)} °C atteint</li>)}
    </ul>
  )
}

function Previsions({ previsions, maintenant, onConseils }) {
  const jours = previsions.jours.filter(j => j.date >= aujourdhui(maintenant))
  const alertes = alertesMeteo(jours)
  const chaleurs = alertes.filter(a => a.type === 'chaleur')
  return (
    <section aria-labelledby="meteo-alertes">
      <h3 id="meteo-alertes">Alertes</h3>
      <p className="small muted">Prévisions obtenues le {new Date(previsions.obtenuLe).toLocaleString('fr-FR')}.</p>
      {jours.length === 0 ? <p className="panel-empty">Ces prévisions sont dépassées : actualisez.</p> : (
        <>
          {alertes.length === 0
            ? <p className="small">Aucune alerte sur les jours prévus.</p>
            : (
              <ul>
                {alertes.map(a => (
                  <li key={a.type + a.date} className="warn-text">
                    {TYPES[a.type].titre} : {jourMois(a.date)}, {virgule(a.valeur)} {TYPES[a.type].unite}
                  </li>
                ))}
              </ul>
            )}
          {chaleurs.length > 0 && (
            <>
              <PlantesTouchees tmaxC={Math.max(...chaleurs.map(a => a.valeur))} saison={maintenant.getFullYear()} />
              {onConseils && <button type="button" className="btn-secondary small" onClick={onConseils}>Voir les conseils chaleur et sécheresse</button>}
            </>
          )}
          <table className="table-creation table-climat">
            <caption>Jours à venir</caption>
            <thead><tr><th scope="col">Jour</th><th scope="col">Minimale (°C)</th><th scope="col">Maximale (°C)</th><th scope="col">Pluie (mm)</th></tr></thead>
            <tbody>
              {jours.map(j => (
                <tr key={j.date}>
                  <th scope="row">{jourMois(j.date)}</th>
                  <td>{virgule(j.tmin)}</td><td>{virgule(j.tmax)}</td><td>{virgule(j.pluie)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="small muted">
        <a href={ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{ATTRIBUTION.texte}</a>, licence{' '}
        <a href={ATTRIBUTION.licenceUrl} target="_blank" rel="noopener noreferrer">{ATTRIBUTION.licence}</a>.
      </p>
    </section>
  )
}

export default function MeteoPage({ telecharger, onConseils, maintenant: impose }) {
  const terrain = useLiveQuery(() => getSetting('terrain'), [], false)
  const active = useLiveQuery(lireMeteoActive, [], null)
  const previsions = useLiveQuery(lirePrevisions, [], false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [maintenant] = useState(() => impose ?? new Date())
  const demande = useRef(false)

  const arrondie = terrain ? arrondirPosition(terrain) : null
  const pret = Boolean(active && arrondie)

  async function actualiser() {
    setErreur('')
    setEnCours(true)
    try {
      await enregistrerPrevisions(await obtenirPrevisions({ position: terrain, telecharger, maintenant: impose ?? new Date() }))
    } catch (e) {
      setErreur(`Prévisions indisponibles : ${e.message}`)
    } finally {
      setEnCours(false)
    }
  }

  // une demande à l'ouverture de la page, ou dès l'activation
  useEffect(() => {
    if (!pret) { demande.current = false; return }
    if (demande.current) return
    demande.current = true
    actualiser()
    // actualiser lit le terrain du moment : seul le passage à « prêt » déclenche la demande
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pret])

  if (terrain === false || active === null || previsions === false) return <p className="muted">Chargement…</p>

  return (
    <div className="calendrier-page page-climat">
      <h2>Météo à venir</h2>
      <p className="muted small">Alertes sur les {JOURS} prochains jours. Elles ne s&apos;affichent que sur cette page : l&apos;application n&apos;envoie pas de notification.</p>

      <section aria-labelledby="meteo-activation">
        <h3 id="meteo-activation">Prévisions en ligne (facultatives)</h3>
        <label className="toggle-label">
          <input type="checkbox" checked={active} onChange={e => activerMeteo(e.target.checked)} />
          Autoriser les prévisions en ligne et les alertes
        </label>
        <p className="small muted">Désactivées par défaut. Sans elles, l&apos;application reste complète.</p>
        {arrondie ? (
          <div className="info-badge small">
            <p><strong>Ce qui part sur le réseau</strong>, à chaque ouverture de cette page tant que la case est cochée :</p>
            <ul>
              <li>Destinataire : Open-Meteo, <code>{HOTE}</code></li>
              <li>Position : latitude {virgule(arrondie.lat)}, longitude {virgule(arrondie.lon)}, arrondies à 0,1° (environ 10 km)</li>
              <li>Comme pour toute page web : votre adresse IP et le nom de votre navigateur</li>
            </ul>
            <p>Rien d&apos;autre : ni le nom du jardin, ni le plan, ni les cultures.</p>
          </div>
        ) : (
          <p className="info-badge small">Position du terrain non renseignée : saisissez sa latitude et sa longitude dans Administration › Terrain.</p>
        )}
        <div className="admin-actions">
          <button type="button" className="btn-primary small" onClick={actualiser} disabled={!pret || enCours}>
            {enCours ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>
        {erreur && <p className="field-error" role="alert">{erreur}</p>}
      </section>

      {previsions && <Previsions previsions={previsions} maintenant={maintenant} onConseils={onConseils} />}

      <p className="small muted">
        Seuils : gel, {SEUILS.gel.texte} ; chaleur, {SEUILS.chaleur.texte} (UC Master Gardeners, ce n&apos;est pas
        la définition officielle de la canicule) ; pluie, {SEUILS.pluie.texte} (Météo-France, Climadiag).
        Une prévision peut se tromper, et une cuvette gèle avant la grille de 10 km.
      </p>
    </div>
  )
}
