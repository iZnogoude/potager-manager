import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'
import { calendrierCulture, tachesAVenir, COMPOST } from '../../calendrier'
import { aujourdhui } from '../../journal'
import { sourceDe } from '../../catalogue/catalogue'
import { dateGelRetenue, formaterJourMois, lireGelEnregistre } from '../../gel'
import { BORNES, lireNombre } from '../../saisie'
import RappelGel from '../gel/RappelGel'

// ─── Calendrier cultural : vue annuelle semis / plantation / récolte (CDC F1.3, #13) ───

const NOMS = { semisAbri: 'Semis sous abri', semis: 'Semis en place', repiquage: 'Repiquage', plantation: 'Plantation', recolte: 'Récolte' }
const MODES = { repiquage: 'Repiquer', semis: 'Semer en place', plantation: 'Planter' }
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const FAMILLES = { semisAbri: 'semis', semis: 'semis', repiquage: 'plantation', plantation: 'plantation', recolte: 'recolte' }

function jour(iso, annee) {
  const texte = formaterJourMois(iso.slice(5))
  return iso.startsWith(`${annee}-`) ? texte : `${texte} ${iso.slice(0, 4)}`
}

function periode(e, annee) {
  if (e.ouvert) return `à partir du ${jour(e.debut, annee)}`
  if (e.debut === e.fin) return `le ${jour(e.debut, annee)}`
  return `du ${jour(e.debut, annee)} au ${jour(e.fin, annee)}`
}

const mention = e => {
  if (e.saisie) return ' (date saisie)'
  if (e.decalage) return ` (décalé de ${e.decalage > 0 ? '+' : ''}${e.decalage} jours)`
  return ''
}

// Position d'une date dans l'année, en % (bornée à l'année affichée)
function position(iso, annee) {
  const debut = Date.UTC(annee, 0, 1), fin = Date.UTC(annee + 1, 0, 1)
  const t = Date.parse(`${iso}T00:00:00Z`)
  return Math.min(100, Math.max(0, ((t - debut) / (fin - debut)) * 100))
}

// Dessin de la frise : redondant avec la liste de dates, donc masqué aux lecteurs d'écran
function Frise({ etapes, annee, gel }) {
  const reperes = [dateGelRetenue(gel), gel.premiere].filter(Boolean)
  const visibles = etapes.filter(e => e.fin >= `${annee}-01-01` && e.debut <= `${annee}-12-31`)
  return (
    <div className="frise" aria-hidden="true">
      {visibles.map(e => {
        const gauche = position(e.debut, annee)
        const largeur = position(e.fin, annee) - gauche
        return (
          <span key={e.cle} className={`barre barre-${FAMILLES[e.type]}`} title={`${NOMS[e.type]} ${periode(e, annee)}`}
            style={{ left: `${gauche}%`, width: `${Math.max(largeur, 0.8)}%` }} />
        )
      })}
      {reperes.map(d => <span key={d} className="repere-gel" style={{ left: `${position(`${annee}-${d}`, annee)}%` }} />)}
    </div>
  )
}

function Ajustement({ culture, calendrier, onFini }) {
  const decalables = calendrier.etapes.filter(e => !e.saisie)
  const [mode, setMode] = useState(calendrier.mode ?? '')
  const [textes, setTextes] = useState(() => Object.fromEntries(decalables.map(e => [e.cle, String(e.decalage ?? 0)])))
  const [erreur, setErreur] = useState('')

  async function enregistrer(ev) {
    ev.preventDefault()
    const decalages = { ...culture.decalages }
    for (const e of decalables) {
      const r = lireNombre(textes[e.cle], BORNES.decalageJours, { entier: true })
      if (!r.ok) { setErreur(r.message); return }
      decalages[e.cle] = r.valeur
    }
    await db.cultures.update(culture.id, calendrier.modes.length > 1 ? { decalages, mode } : { decalages })
    onFini()
  }

  async function revenir() {
    await db.cultures.update(culture.id, { decalages: {} })
    onFini()
  }

  return (
    <form className="ajustement" onSubmit={enregistrer} noValidate>
      {calendrier.modes.length > 1 && (
        <label>Façon de mettre en place
          <select value={mode} onChange={e => setMode(e.target.value)}>
            {calendrier.modes.map(m => <option key={m} value={m}>{MODES[m] ?? m}</option>)}
          </select>
        </label>
      )}
      {decalables.map(e => (
        <label key={e.cle}>Décaler : {NOMS[e.type]} (jours)
          <input inputMode="numeric" value={textes[e.cle]} onChange={ev => setTextes(t => ({ ...t, [e.cle]: ev.target.value }))} />
        </label>
      ))}
      <p className="muted small">Positif : plus tard ; négatif : plus tôt. Les dates saisies sur la planche se changent sur la planche.</p>
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      <div className="admin-actions">
        <button type="submit" className="btn-primary small">Enregistrer les décalages</button>
        <button type="button" className="btn-secondary small" onClick={revenir}>Revenir aux dates calculées</button>
        <button type="button" className="btn-ghost small" onClick={onFini}>Annuler</button>
      </div>
    </form>
  )
}

function Ligne({ titre, plante, culture, gel, annee }) {
  const [ouvert, setOuvert] = useState(false)
  const calendrier = calendrierCulture({ plante, culture, gel, annee })
  const sources = [...new Set([plante.semisAbri, plante.miseEnPlace, plante.recolteJours]
    .map(v => v?.source && sourceDe(v.source)?.court).filter(Boolean))]
  const ajustable = culture && (calendrier.etapes.some(e => !e.saisie) || calendrier.modes.length > 1)
  return (
    <article className="ligne-calendrier">
      <h3>{titre}</h3>
      <Frise etapes={calendrier.etapes} annee={annee} gel={gel} />
      <ul className="etapes">
        {calendrier.etapes.map(e => (
          <li key={e.cle}>
            <span className={`pastille barre-${FAMILLES[e.type]}`} aria-hidden="true" />
            {NOMS[e.type]} : {periode(e, annee)}{mention(e)}
          </li>
        ))}
      </ul>
      {calendrier.manques.map(m => <p key={m} className="muted small">{m}</p>)}
      {sources.length > 0 && <p className="muted small">Sources des écarts : {sources.join(' ; ')}</p>}
      {ajustable && !ouvert && (
        <button type="button" className="btn-secondary small" aria-label={`Ajuster les dates de ${titre}`} onClick={() => setOuvert(true)}>
          Ajuster les dates
        </button>
      )}
      {ouvert && <Ajustement culture={culture} calendrier={calendrier} onFini={() => setOuvert(false)} />}
    </article>
  )
}

const VERBES = {
  semisAbri: 'Semer sous abri', semis: 'Semer en place', repiquage: 'Repiquer',
  plantation: 'Planter', recolte: 'Récolter', compost: 'Apporter du compost',
}

// Ce qui reste à faire ces prochaines semaines (CDC F1.10, #15)
function AFaire({ donnees }) {
  const [semaines, setSemaines] = useState(4)
  const jour = aujourdhui()
  const annee = Number(jour.slice(0, 4))
  const taches = tachesAVenir({ ...donnees, jour, semaines })
  const nomPlante = new Map(donnees.plantes.map(p => [p.id, p.nom]))
  const nomPlanche = new Map(donnees.planches.map(p => [p.id, p.nom || 'Planche']))

  return (
    <section className="a-faire" aria-labelledby="titre-a-faire">
      <h3 id="titre-a-faire">À faire</h3>
      <label>Sur les
        <select value={semaines} onChange={e => setSemaines(Number(e.target.value))}>
          {[2, 4, 8].map(n => <option key={n} value={n}>{n} prochaines semaines</option>)}
        </select>
      </label>
      {taches.length === 0
        ? <p className="muted small">Rien à faire sur cette période, d&apos;après vos cultures et votre journal.</p>
        : (
          <ul>
            {taches.map(t => (
              <li key={t.cle}>
                <strong>{VERBES[t.type]}</strong>
                {t.planteId && ` : ${nomPlante.get(t.planteId)}`} — {nomPlanche.get(t.plancheId)}, {periode(t, annee)}
              </li>
            ))}
          </ul>
        )}
      {taches.some(t => t.type === 'compost') && (
        <p className="muted small">
          Compost : environ {COMPOST.epaisseurCm} cm en surface en fin d&apos;hiver (repère britannique,{' '}
          {sourceDe(COMPOST.source).court}).
        </p>
      )}
      <p className="muted small">Notez-le dans le journal de la planche : la tâche disparaît.</p>
    </section>
  )
}

export default function CalendrierPage({ onSaisirGel }) {
  const donnees = useLiveQuery(async () => ({
    cultures: await db.cultures.toArray(),
    plantes: await db.plantes.toArray(),
    planches: await db.planches.toArray(),
    gel: await lireGelEnregistre(),
    journal: await db.journal.toArray(),
  }), [])
  const [annee, setAnnee] = useState(() => new Date().getFullYear())
  const [plancheId, setPlancheId] = useState('')
  const [planteId, setPlanteId] = useState('')

  if (!donnees) return <p className="muted">Chargement…</p>
  const { cultures, plantes, planches, gel } = donnees
  const plante = new Map(plantes.map(p => [p.id, p]))
  const planche = new Map(planches.map(p => [p.id, p]))
  const courante = new Date().getFullYear()
  const annees = [...new Set([courante, courante + 1, annee, ...cultures.map(c => c.saison)])].sort()

  const lignes = cultures
    .filter(c => c.saison === annee && plante.has(c.planteId))
    .filter(c => !plancheId || c.plancheId === Number(plancheId))
    .filter(c => !planteId || c.planteId === Number(planteId))
    .map(c => ({
      cle: c.id, culture: c, plante: plante.get(c.planteId),
      titre: `${plante.get(c.planteId).nom} — ${planche.get(c.plancheId)?.nom || 'Planche'}`,
    }))
    .sort((a, b) => a.titre.localeCompare(b.titre, 'fr'))
  // Plante choisie mais cultivée nulle part : on montre quand même ses repères
  const choisie = plante.get(Number(planteId))
  if (!lignes.length && choisie && !plancheId) {
    lignes.push({ cle: 'reperes', plante: choisie, titre: `${choisie.nom} — repères du catalogue` })
  }

  return (
    <div className="page-calendrier">
      <h2>Calendrier</h2>
      <RappelGel onSaisir={onSaisirGel} />
      <AFaire donnees={donnees} />
      {dateGelRetenue(gel) && (
        <>
          <div className="filtres-calendrier">
            <label>Saison
              <select value={annee} onChange={e => setAnnee(Number(e.target.value))}>
                {annees.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
            <label>Planche
              <select value={plancheId} onChange={e => setPlancheId(e.target.value)}>
                <option value="">Toutes les planches</option>
                {planches.map(p => <option key={p.id} value={p.id}>{p.nom || 'Planche'}</option>)}
              </select>
            </label>
            <label>Plante
              <select value={planteId} onChange={e => setPlanteId(e.target.value)}>
                <option value="">Toutes les plantes</option>
                {plantes.filter(p => !p.retiree).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
                  .map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
          </div>
          <p className="muted small">
            Repères indicatifs : ajustez-les à ce que vous observez chez vous. Les traits verticaux
            marquent vos dates de gel.
          </p>
          {lignes.length === 0 && (
            <p className="panel-empty">Aucune culture pour ce choix. Ajoutez des cultures dans l&apos;onglet « cultures » d&apos;une planche.</p>
          )}
          {lignes.length > 0 && (
            <div className="mois" aria-hidden="true">{MOIS_COURTS.map(m => <span key={m}>{m}</span>)}</div>
          )}
          {lignes.map(({ cle, ...l }) => <Ligne key={`${cle}-${annee}`} {...l} gel={gel} annee={annee} />)}
        </>
      )}
    </div>
  )
}
