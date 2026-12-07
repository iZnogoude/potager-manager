import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2, Plus, Save, TriangleAlert } from 'lucide-react'
import { db } from '../../db/database'
import { sourceDe, NIVEAUX, NIVEAU_NON_SOURCE } from '../../catalogue/catalogue'
import { MECANISMES, formulation, alertesAssociation } from '../../catalogue/associations'
import { lireCulture, lireDistanceVoisinage } from '../../cultures'
import { GROUPES_ROTATION } from '../../catalogue/format'
import { alerteRotation, familleDe, historiqueRotation, lireCycle } from '../../rotation'

// ─── Onglet Cultures d'une planche (CDC F1.1, F1.4 ; #12) ────────────────────

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')
const date = iso => iso.split('-').reverse().join('/')

const SAISIE_VIDE = () => ({
  planteId: '', saison: String(new Date().getFullYear()),
  dateSemis: '', datePlantation: '', quantite: '', surfaceM2: '',
})
const enSaisie = c => Object.fromEntries(Object.keys(SAISIE_VIDE()).map(k => [k, c[k] === null || c[k] === undefined ? '' : String(c[k])]))

const detail = c => [
  c.dateSemis && `semis le ${date(c.dateSemis)}`,
  c.datePlantation && `plantation le ${date(c.datePlantation)}`,
  c.quantite && `${c.quantite} plant${c.quantite > 1 ? 's' : ''}`,
  c.surfaceM2 && `${String(c.surfaceM2).replace('.', ',')} m²`,
].filter(Boolean).join(' · ')

function Alertes({ alertes, nomPlante, role }) {
  if (!alertes.length) return null
  return (
    <div className="alertes-association" role={role}>
      {alertes.map(({ association: a, autrePlanteId, planche, voisine }) => {
        const niveau = a.niveau ? NIVEAUX[a.niveau] : NIVEAU_NON_SOURCE
        const source = a.source ? sourceDe(a.source) : null
        return (
          <div key={`${a.id}-${planche.id}-${autrePlanteId}`} className={`alerte-association alerte-${a.niveau ?? 'non-source'}`}>
            <p>
              <TriangleAlert size={12} aria-hidden="true"/>{' '}
              <strong>Mauvaise association avec {nomPlante(autrePlanteId)}</strong>{' '}
              {voisine ? `(planche voisine « ${planche.nom || 'Planche'} »)` : '(dans cette planche)'}
            </p>
            <p><span className={`niveau-badge niveau-${a.niveau ?? 'non-source'}`} title={niveau.sens}>{niveau.libelle}</span></p>
            <p>{formulation(a)}</p>
            <p className="muted">Mécanisme : {a.mecanisme ? MECANISMES[a.mecanisme] : 'non précisé par la source'}</p>
            {source && <p className="muted">Source : {source.court}</p>}
          </div>
        )
      })}
    </div>
  )
}

function AlerteRotation({ alerte, nomPlante, cycle, role }) {
  if (!alerte) return null
  const source = sourceDe('rhs-rotation')
  const revient = alerte.famille ?? `Le groupe ${GROUPES_ROTATION[alerte.groupe]}`
  return (
    <div className="alertes-association" role={role}>
      <div className="alerte-association">
        <p>
          <TriangleAlert size={12} aria-hidden="true"/>{' '}
          <strong>Retour trop tôt</strong>{' : '}{revient} déjà sur cette planche en {alerte.derniereSaison} ({alerte.planteIds.map(nomPlante).join(', ')}).
        </p>
        <p>Avec un cycle de {cycle} ans, attendre {alerte.saisonConseillee}.</p>
        <p><span className={`niveau-badge niveau-${source.niveau}`} title={NIVEAUX[source.niveau].sens}>{NIVEAUX[source.niveau].libelle}</span></p>
        <p className="muted">Source : {source.court}</p>
      </div>
    </div>
  )
}

// Familles passées sur la planche, d'après les cultures et le journal (#16)
function Historique({ historique, plantes, nomPlante }) {
  if (!historique.length) return null
  const familles = ids => {
    const groupes = new Map()
    for (const id of ids) {
      const f = familleDe(plantes.get(id)) ?? 'famille non renseignée'
      groupes.set(f, [...(groupes.get(f) ?? []), nomPlante(id)])
    }
    return [...groupes].map(([f, noms]) => `${f} (${noms.join(', ')})`).join(' ; ')
  }
  return (
    <section className="historique-planche" aria-labelledby="titre-historique">
      <span id="titre-historique" className="editor-sublabel">Historique de la planche</span>
      {historique.map(h => <p key={h.saison}><strong>{h.saison}</strong> : {familles(h.planteIds)}</p>)}
    </section>
  )
}

export default function CulturesPlanche({ planche, planches }) {
  const donnees = useLiveQuery(async () => ({
    cultures: await db.cultures.toArray(),
    plantes: await db.plantes.toArray(),
    associations: await db.associations.toArray(),
    distanceCm: await lireDistanceVoisinage(),
    journal: await db.journal.toArray(),
    cycle: await lireCycle(),
  }), [])
  const [saisie, setSaisie] = useState(SAISIE_VIDE)
  const [modifiee, setModifiee] = useState(null) // id de la culture en cours de modification
  const [erreur, setErreur] = useState('')

  if (!donnees) return <p className="editor-hint">Chargement…</p>
  const { cultures, plantes, associations, distanceCm, journal, cycle } = donnees
  const parId = new Map(plantes.map(p => [p.id, p]))
  const nomPlante = id => parId.get(id)?.nom ?? 'plante supprimée'
  const ici = cultures.filter(c => c.plancheId === planche.id)
    .sort((a, b) => b.saison - a.saison || nomPlante(a.planteId).localeCompare(nomPlante(b.planteId), 'fr'))
  const alertesDe = (planteId, saison) => alertesAssociation({
    planteId, saison, plancheId: planche.id, planches, cultures, associations, distanceCm, plantes,
  })

  // La culture en cours de modification ne compte pas dans son propre historique
  const rotationDe = (planteId, saison, sauf) => alerteRotation({
    plancheId: planche.id, planteId, saison, cycle, plantes, journal,
    cultures: cultures.filter(c => c.id !== sauf),
  })

  // Alerte avant l'enregistrement, dès que la plante et la saison sont choisies
  const alertesSaisie = saisie.planteId ? alertesDe(Number(saisie.planteId), Number(saisie.saison)) : []

  const champ = nom => ({ value: saisie[nom], onChange: e => setSaisie(s => ({ ...s, [nom]: e.target.value })) })

  function finir() {
    setSaisie(SAISIE_VIDE())
    setModifiee(null)
    setErreur('')
  }

  async function enregistrer(ev) {
    ev.preventDefault()
    const r = lireCulture(saisie)
    if (!r.ok) { setErreur(r.message); return }
    if (modifiee) await db.cultures.update(modifiee, r.valeur)
    else await db.cultures.add({ ...r.valeur, plancheId: planche.id })
    finir()
  }

  async function retirer(id) {
    await db.cultures.delete(id)
    if (modifiee === id) finir()
  }

  return (
    <div className="editor-fields cultures-planche">
      {ici.length === 0
        ? <p className="editor-hint">Aucune culture dans cette planche.</p>
        : (
          <ul className="liste-cultures">
            {ici.map(c => {
              const nom = `${nomPlante(c.planteId)} ${c.saison}`
              return (
                <li key={c.id}>
                  <div className="culture-ligne">
                    <span><strong>{nomPlante(c.planteId)}</strong> — {c.saison}</span>
                    <button type="button" className="btn-icon" aria-label={`Modifier la culture ${nom}`} title="Modifier"
                      onClick={() => { setModifiee(c.id); setSaisie(enSaisie(c)); setErreur('') }}>
                      <Pencil size={12} aria-hidden="true"/>
                    </button>
                    <button type="button" className="btn-icon danger" aria-label={`Retirer la culture ${nom}`} title="Retirer"
                      onClick={() => retirer(c.id)}>
                      <Trash2 size={12} aria-hidden="true"/>
                    </button>
                  </div>
                  {detail(c) && <p className="muted">{detail(c)}</p>}
                  <Alertes alertes={alertesDe(c.planteId, c.saison)} nomPlante={nomPlante} />
                  <AlerteRotation alerte={rotationDe(c.planteId, c.saison, c.id)} nomPlante={nomPlante} cycle={cycle} />
                </li>
              )
            })}
          </ul>
        )}
      <form className="editor-fields" onSubmit={enregistrer} noValidate>
        <span className="editor-sublabel">{modifiee ? 'Modifier la culture' : 'Nouvelle culture'}</span>
        <label>Plante
          <select {...champ('planteId')}>
            <option value="">Choisir…</option>
            {plantes.filter(p => !p.retiree || String(p.id) === saisie.planteId).sort(parNom)
              .map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
        <label>Saison (année)<input inputMode="numeric" {...champ('saison')} /></label>
        <Alertes alertes={alertesSaisie} nomPlante={nomPlante} role="status" />
        {saisie.planteId && (
          <AlerteRotation alerte={rotationDe(Number(saisie.planteId), Number(saisie.saison), modifiee)}
            nomPlante={nomPlante} cycle={cycle} role="status" />
        )}
        <label>Date de semis<input type="date" {...champ('dateSemis')} /></label>
        <label>Date de plantation<input type="date" {...champ('datePlantation')} /></label>
        <label>Quantité (plants)<input inputMode="numeric" {...champ('quantite')} /></label>
        <label>Surface (m²)<input inputMode="decimal" {...champ('surfaceM2')} /></label>
        {erreur && <p className="field-error" role="alert">{erreur}</p>}
        <button type="submit" className="btn-primary small">
          {modifiee ? <><Save size={13} aria-hidden="true"/> Enregistrer la culture</> : <><Plus size={13} aria-hidden="true"/> Ajouter la culture</>}
        </button>
        {modifiee && <button type="button" className="btn-ghost small" onClick={finir}>Annuler</button>}
      </form>
      <Historique historique={historiqueRotation({ plancheId: planche.id, cultures, journal })} plantes={parId} nomPlante={nomPlante} />
      <p className="editor-hint">
        Planches voisines : bords à {distanceCm} cm au plus (réglable dans Administration, Terrain).
      </p>
    </div>
  )
}
