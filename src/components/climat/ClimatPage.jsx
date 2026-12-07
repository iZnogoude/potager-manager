import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting } from '../../db/database'
import {
  arrondirPosition, periodeParDefaut, requeteOpenMeteo, requeteMeteoFrance, analyserClimat,
  enregistrerAnalyse, derniereAnalyse, gelPropose, lireClimatActive, activerClimat,
  lireChoixClimat, enregistrerChoixClimat, ATTRIBUTIONS, ANNEES_GEL_MIN, DEPARTEMENTS_METEO_FRANCE,
} from '../../climat'
import { formaterJourMois, lireGelEnregistre, enregistrerGel, dateGelRetenue, RISQUES } from '../../gel'

// ─── Climat du terrain : gelées d'après 30 ans d'historique (F2.5) ────────────
// 1 : Open-Meteo (#26) ; 2 : station Météo-France la plus proche (#27).

// « 1er juillet 1996 », « 7 décembre 2026 » (le jour 1 s'écrit « 1er »)
const formaterDateIso = iso => {
  const d = new Date(iso)
  return `${formaterJourMois(`${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)} ${d.getFullYear()}`
}
const formaterPeriode = p => `du ${formaterDateIso(p.debut)} au ${formaterDateIso(p.fin)} (${p.saisons} saisons de juillet à juin)`
const virgule = n => String(n).replace('.', ',')

/** Écran d'information : ce qui part, vers qui, avant tout envoi. */
function Envoi({ position, periode, choix }) {
  const arrondie = arrondirPosition(position)
  if (!arrondie) {
    return (
      <p className="info-badge small">
        Position du terrain non renseignée : saisissez sa latitude et sa longitude dans
        Administration › Terrain pour lancer l&apos;analyse.
      </p>
    )
  }
  if (choix.source === 'meteo-france') {
    if (!choix.departement) return <p className="info-badge small">Choisissez le département où chercher la station.</p>
    const { hote } = requeteMeteoFrance(choix.departement)
    return (
      <div className="info-badge small">
        <p><strong>Ce qui part sur le réseau quand vous lancez l&apos;analyse</strong> (liste puis fichiers du département) :</p>
        <ul>
          <li>Destinataire : Météo-France (fichiers publiés sur data.gouv.fr), <code>{hote}</code></li>
          <li>Le numéro du département : {choix.departement}. Aucune coordonnée : la station la plus proche est choisie sur votre appareil.</li>
          <li>Téléchargement des fichiers du département couvrant la période (plusieurs mégaoctets)</li>
          <li>Comme pour toute page web : votre adresse IP et le nom de votre navigateur</li>
        </ul>
        <p>Rien d&apos;autre : ni le nom du jardin, ni le plan, ni les cultures.</p>
      </div>
    )
  }
  const { hote } = requeteOpenMeteo(arrondie, periode)
  return (
    <div className="info-badge small">
      <p><strong>Ce qui part sur le réseau quand vous lancez l&apos;analyse</strong> (une seule requête) :</p>
      <ul>
        <li>Destinataire : Open-Meteo, <code>{hote}</code></li>
        <li>
          Position : latitude {virgule(arrondie.lat)}, longitude {virgule(arrondie.lon)}, arrondies à 0,1°
          (environ 10 km ; les données ne sont pas plus fines)
        </li>
        <li>Période : {formaterPeriode(periode)}</li>
        <li>Comme pour toute page web : votre adresse IP et le nom de votre navigateur</li>
      </ul>
      <p>Rien d&apos;autre : ni le nom du jardin, ni le plan, ni les cultures.</p>
    </div>
  )
}

function Attribution({ source }) {
  const a = ATTRIBUTIONS[source] ?? ATTRIBUTIONS['open-meteo']
  return (
    <p className="small muted">
      <a href={a.url} target="_blank" rel="noopener noreferrer">{a.texte}</a>, licence{' '}
      <a href={a.licenceUrl} target="_blank" rel="noopener noreferrer">{a.licence}</a>. {a.modifications}
    </p>
  )
}

const valeur = d => (d ? formaterJourMois(d) : '—')

function ecartAltitude(m) {
  if (m === null || m === undefined) return 'altitude du terrain non renseignée (Administration › Terrain)'
  if (m === 0) return 'même altitude que le terrain'
  return `${Math.abs(m)} m plus ${m > 0 ? 'haut' : 'bas'} que le terrain`
}

/** Station Météo-France retenue : distance et écart d'altitude avec le terrain. */
function Station({ analyse }) {
  const { station, stationsEcartees = [] } = analyse
  return (
    <div className="info-badge small">
      <p>
        <strong>Station Météo-France : {station.nom}</strong> ({station.num}), à {virgule(station.distanceKm)} km
        du terrain, altitude {station.altitude ?? 'non publiée'} m : {ecartAltitude(station.ecartAltitudeM)}.
      </p>
      {stationsEcartees.length > 0 && (
        <p>Stations plus proches écartées, série incomplète sur la période : {stationsEcartees.join(', ')}.</p>
      )}
      <p>
        <strong>Estimation régionale, pas la vérité de votre jardin.</strong> Une station loin du terrain ou
        à une autre altitude peut avoir un tout autre climat : il fait en général plus froid plus haut, et
        une station en ville gèle moins qu&apos;un jardin à la campagne. Corrigez si vous observez autre chose.
      </p>
    </div>
  )
}

function Resultats({ analyse }) {
  const { gel, cellule, station, periode, calculeLe, source } = analyse
  const peu = gel.derniere.anneesAvecGel < ANNEES_GEL_MIN || gel.premiere.anneesAvecGel < ANNEES_GEL_MIN
  return (
    <section aria-labelledby="climat-resultats">
      <h3 id="climat-resultats">Gelées : estimation régionale</h3>
      {station ? <Station analyse={analyse} /> : (
        <p className="info-badge small">
          <strong>Estimation régionale, pas la vérité de votre jardin.</strong> Ces chiffres viennent
          d&apos;une grille d&apos;environ 10 km qui lisse les extrêmes : elle manque souvent les gelées les
          plus tardives. En ville, il gèle plus tôt en saison et moins tard au printemps ; dans un creux ou
          un fond de vallée, c&apos;est l&apos;inverse. Corrigez si vous observez autre chose.
        </p>
      )}
      <table className="table-creation table-climat">
        <caption>Dates de gelée (gel : température minimale de 0 °C ou moins)</caption>
        <thead>
          <tr>
            <th scope="col">Gelée</th>
            <th scope="col">1 année sur 2</th>
            <th scope="col">1 année sur 5</th>
            <th scope="col">Extrême observé</th>
            <th scope="col">Années avec gel</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Dernière gelée de printemps</th>
            <td>{valeur(gel.derniere.mediane)}</td>
            <td>{gel.derniere.quintile ? `gèle encore après le ${valeur(gel.derniere.quintile)}` : '—'}</td>
            <td>{valeur(gel.derniere.extreme)}</td>
            <td>{gel.derniere.anneesAvecGel} sur {gel.saisons}</td>
          </tr>
          <tr>
            <th scope="row">Première gelée d&apos;automne</th>
            <td>{valeur(gel.premiere.mediane)}</td>
            <td>{gel.premiere.quintile ? `gèle déjà avant le ${valeur(gel.premiere.quintile)}` : '—'}</td>
            <td>{valeur(gel.premiere.extreme)}</td>
            <td>{gel.premiere.anneesAvecGel} sur {gel.saisons}</td>
          </tr>
        </tbody>
      </table>
      {peu && (
        <p className="small">
          Pas de date « 1 année sur 2 » ni « 1 année sur 5 » avec 15 années de gel ou moins : trop peu
          d&apos;années pour une estimation (règle de Météo-France).
        </p>
      )}
      <ul className="small">
        <li>
          Saison sans gel : {gel.saisonSansGel.medianeJours === null
            ? 'non calculable'
            : `${gel.saisonSansGel.medianeJours} jours sans gel entre la dernière et la première gelée, 1 année sur 2 (sur ${gel.saisonSansGel.annees} années)`}
        </li>
        <li>Jours de gel par an : {gel.joursDeGelParAn === null ? 'non calculable' : `${virgule(gel.joursDeGelParAn)} en moyenne`}</li>
      </ul>
      <p className="small muted">
        Période : {formaterPeriode(periode)}
        {gel.saisonsIncompletes > 0 && `, dont ${gel.saisonsIncompletes} saison(s) incomplète(s) écartée(s)`}.
        {cellule && ` Point de grille Open-Meteo : latitude ${virgule(cellule.lat.toFixed(2))}, longitude ${virgule(cellule.lon.toFixed(2))}, altitude ${cellule.altitude} m.`}
        {' '}Calculé le {formaterDateIso(calculeLe)}.
      </p>
      <Attribution source={source} />
    </section>
  )
}

function Reprise({ analyse, onCorriger }) {
  const gel = useLiveQuery(lireGelEnregistre, [], false)
  const [message, setMessage] = useState('')
  if (gel === false) return null
  const propose = gelPropose(analyse, gel)
  async function reprendre() {
    await enregistrerGel(propose)
    setMessage(`Dates de gel du terrain enregistrées. Date de dernière gelée retenue : ${formaterJourMois(dateGelRetenue(propose))} (${RISQUES[propose.risque]}).`)
  }
  return (
    <section aria-labelledby="climat-reprise">
      <h3 id="climat-reprise">Date de gel du terrain</h3>
      {propose ? (
        <>
          <p className="small">
            Proposition : dernière gelée au {formaterJourMois(propose.derniere.mediane)} (1 année sur 2) et au{' '}
            {formaterJourMois(propose.derniere.quintile)} (1 année sur 5), première gelée d&apos;automne au{' '}
            {formaterJourMois(propose.premiere)}. Le risque déjà choisi est gardé ({RISQUES[propose.risque]}).
          </p>
          <p className="small muted">
            Dates actuelles : dernière gelée {formaterJourMois(gel?.derniere?.mediane)} (1 année sur 2),{' '}
            {formaterJourMois(gel?.derniere?.quintile)} (1 année sur 5), première gelée {formaterJourMois(gel?.premiere)}.
          </p>
          <div className="admin-actions">
            <button type="button" className="btn-primary small" onClick={reprendre}>Reprendre ces dates</button>
            {onCorriger && <button type="button" className="btn-secondary small" onClick={onCorriger}>Corriger les dates de gel</button>}
          </div>
          {message && <p className="small" role="status">{message}</p>}
        </>
      ) : (
        <p className="small">Aucune date à proposer : pas de date « 1 année sur 2 » de dernière gelée au printemps.</p>
      )}
    </section>
  )
}

export default function ClimatPage({ onCorrigerGel, telecharger = url => fetch(url), periode: periodeImposee }) {
  const terrain = useLiveQuery(() => getSetting('terrain'), [], false)
  const active = useLiveQuery(lireClimatActive, [], null)
  const analyse = useLiveQuery(derniereAnalyse, [], false)
  const choix = useLiveQuery(lireChoixClimat, [], null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [periode] = useState(() => periodeImposee ?? periodeParDefaut())

  if (terrain === false || active === null || analyse === false || choix === null) return <p className="muted">Chargement…</p>
  const position = { lat: terrain?.lat, lon: terrain?.lon }
  const possible = active && arrondirPosition(position) && !enCours && (choix.source !== 'meteo-france' || choix.departement)
  const choisir = modif => enregistrerChoixClimat({ ...choix, ...modif })

  async function lancer() {
    setErreur('')
    setEnCours(true)
    try {
      await enregistrerAnalyse(await analyserClimat({
        source: choix.source, departement: choix.departement, altitude: terrain?.altitude ?? null, position, periode, telecharger,
      }))
    } catch (e) {
      setErreur(`Analyse impossible : ${e.message}`)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="calendrier-page page-climat">
      <h2>Climat du terrain</h2>
      <p className="muted small">
        Dates de gelée estimées d&apos;après 30 ans d&apos;historique météo de votre région : réanalyse
        ERA5 (Copernicus) servie par Open-Meteo, ou mesures de la station Météo-France la plus proche.
        La date de dernière gelée commande le calendrier des semis : l&apos;application vous la propose,
        vous la gardez ou la corrigez.
      </p>

      <section aria-labelledby="climat-analyse">
        <h3 id="climat-analyse">Analyse en ligne (facultative)</h3>
        <label className="toggle-label">
          <input type="checkbox" checked={active} onChange={e => activerClimat(e.target.checked)} />
          Autoriser la connexion à un service météo en ligne pour analyser le climat du terrain
        </label>
        <p className="small muted">Désactivée par défaut. Sans elle, l&apos;application reste complète : les dates de gel se saisissent à la main.</p>
        <fieldset className="champ-gel">
          <legend>Source des données</legend>
          <label className="toggle-label">
            <input type="radio" name="source-climat" checked={choix.source !== 'meteo-france'} onChange={() => choisir({ source: 'open-meteo' })} />
            Open-Meteo (réanalyse, grille d&apos;environ 10 km) : par défaut
          </label>
          <label className="toggle-label">
            <input type="radio" name="source-climat" checked={choix.source === 'meteo-france'} onChange={() => choisir({ source: 'meteo-france' })} />
            Station Météo-France la plus proche (mesures)
          </label>
          {choix.source === 'meteo-france' && (
            <label className="small">
              Département de la station{' '}
              <select value={choix.departement} onChange={e => choisir({ departement: e.target.value })}>
                <option value="">Choisir</option>
                {DEPARTEMENTS_METEO_FRANCE.map(d => <option key={d.code} value={d.code}>{d.code} · {d.nom}</option>)}
              </select>
            </label>
          )}
        </fieldset>
        <Envoi position={position} periode={periode} choix={choix} />
        <div className="admin-actions">
          <button type="button" className="btn-primary small" onClick={lancer} disabled={!possible}>
            {enCours ? 'Analyse en cours…' : analyse ? "Relancer l'analyse" : "Lancer l'analyse"}
          </button>
        </div>
        {enCours && <p className="small" role="status">Téléchargement et lecture de 30 ans de températures…</p>}
        {erreur && <p className="field-error" role="alert">{erreur}</p>}
      </section>

      {analyse
        ? <><Resultats analyse={analyse} /><Reprise analyse={analyse} onCorriger={onCorrigerGel} /></>
        : <p className="panel-empty">Aucune analyse enregistrée.</p>}
    </div>
  )
}
