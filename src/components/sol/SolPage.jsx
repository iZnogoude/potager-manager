import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import {
  METHODES, TEXTURE, PH, classeTexture, pourcentagesBocal, lecturePh, lectureDrainage,
  conseilsSol, lireDiagnostic, saisieDe, lireDiagnostics, enregistrerDiagnostic, supprimerDiagnostic,
} from '../../sol'
import { ZONES } from '../../zones'
import { Cite } from './ConseilSol'

// ─── Diagnostic du sol : tests guidés et résultats (CDC F1.12, #23) ──────────

const deux = n => String(n).padStart(2, '0')
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}` }
const vide = () => ({ ...saisieDe({}), date: aujourdhui() })
const dateFr = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR')
const n = v => v.toLocaleString('fr-FR')
const nomZone = z => (z === null || z === undefined ? 'Terrain entier' : `Zone ${z}`)

function Methode({ m }) {
  return (
    <details className="methode-sol">
      <summary>{m.titre}</summary>
      <p className="small"><strong>Matériel :</strong> {m.materiel}</p>
      <ol className="small">{m.etapes.map(e => <li key={e}>{e}</li>)}</ol>
      <p className="small muted">Limite : {m.limite}</p>
      <p className="small">Sources : {m.sources.map((id, i) => <span key={id}>{i > 0 && ' · '}<Cite id={id} /></span>)}</p>
    </details>
  )
}

function Question({ label, champ, options = [['oui', 'Oui'], ['non', 'Non']] }) {
  return (
    <label>{label}
      <select {...champ}>
        <option value="">— Non testé</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

function Lectures({ d }) {
  const texture = classeTexture(d)
  const bocal = pourcentagesBocal({ sableCm: d.bocalSableCm, limonCm: d.bocalLimonCm, argileCm: d.bocalArgileCm })
  const ph = lecturePh(d.ph)
  const drainage = lectureDrainage(d)
  const lignes = []
  if (texture) {
    lignes.push(['Texture', <>{texture.libelle}. {TEXTURE.finesses[texture.finesse]} <Cite id={TEXTURE.source} /></>])
  }
  if (bocal) {
    lignes.push(['Bocal', <>{bocal.sable} % de sable, {bocal.limon} % de limon, {bocal.argile} % d&apos;argile ; la classe se lit dans le triangle des textures de l&apos;USDA. <Cite id="csu-texture" /></>])
  }
  if (d.ph !== null && d.ph !== undefined) {
    lignes.push(['pH', ph
      ? <>{n(d.ph)} : {ph.libelle.toLowerCase()}. {ph.lecture} {PH.potager.texte} <Cite id={PH.source} /> <Cite id={PH.potager.source} /></>
      : <>{n(d.ph)} : hors des bandes publiées par la RHS (3 à 8), aucune lecture proposée.</>])
  }
  if (d.vinaigre !== null && d.vinaigre !== undefined) {
    lignes.push(['Vinaigre', d.vinaigre ? 'La terre mousse : elle contient du calcaire libre.' : 'Pas de mousse : pas de calcaire libre détecté.'])
  }
  if (drainage) {
    lignes.push(['Drainage', <>{drainage.vitesse !== null && `${n(drainage.vitesse)} cm/h. `}{drainage.texte} <Cite id="ucipm-drainage" /></>])
  }
  if (d.nappeHaute === true) lignes.push(['Nappe', 'Haute (eau apparue dans la fosse en une nuit).'])
  if (d.coucheImpermeable === true) lignes.push(['Couches', 'Couche imperméable sous la terre.'])
  if (!lignes.length) return null
  return (
    <dl className="lectures-sol">
      {lignes.map(([t, v]) => <div key={t}><dt>{t}</dt><dd className="small">{v}</dd></div>)}
    </dl>
  )
}

export default function SolPage() {
  const diagnostics = useLiveQuery(lireDiagnostics, [])
  const [saisie, setSaisie] = useState(vide)
  const [editId, setEditId] = useState(null)
  const [erreur, setErreur] = useState('')

  if (!diagnostics) return <p className="muted">Chargement…</p>
  const champ = cle => ({ value: saisie[cle], onChange: e => setSaisie(s => ({ ...s, [cle]: e.target.value })) })

  async function enregistrer(e) {
    e.preventDefault()
    const r = lireDiagnostic(saisie)
    if (!r.ok) { setErreur(r.message); return }
    setErreur('')
    await enregistrerDiagnostic(editId ? { ...r.valeur, id: editId } : r.valeur)
    setSaisie(vide())
    setEditId(null)
  }
  function modifier(d) {
    setSaisie(saisieDe(d))
    setEditId(d.id)
    setErreur('')
  }
  function annuler() {
    setSaisie(vide())
    setEditId(null)
    setErreur('')
  }
  async function supprimer(d) {
    if (!window.confirm(`Supprimer le diagnostic du ${dateFr(d.date)} ?`)) return
    await supprimerDiagnostic(d.id)
    if (editId === d.id) annuler()
  }

  return (
    <div className="page-calendrier page-sol">
      <h2>Diagnostic du sol</h2>
      <p className="muted small">
        Trois tests simples à faire soi-même : la texture, le pH et le drainage. Leurs résultats
        orientent le choix des planches. Chaque méthode vient d&apos;un organisme de référence ;
        une analyse de laboratoire reste plus précise.
      </p>

      <section aria-labelledby="titre-methodes">
        <h3 id="titre-methodes">Les tests, pas à pas</h3>
        {Object.entries(METHODES).map(([cle, m]) => <Methode key={cle} m={m} />)}
      </section>

      <section aria-labelledby="titre-saisie">
        <h3 id="titre-saisie">{editId ? 'Modifier le diagnostic' : 'Noter un diagnostic'}</h3>
        <form className="form-sol" onSubmit={enregistrer} aria-label={editId ? 'Modifier le diagnostic' : 'Nouveau diagnostic'} noValidate>
          <fieldset>
            <legend>Où et quand</legend>
            <label>Date<input type="date" {...champ('date')} /></label>
            <label>Partie du terrain
              <select {...champ('zone')}>
                <option value="">Terrain entier</option>
                {ZONES.map(z => <option key={z.numero} value={z.numero}>Zone {z.numero} — {z.frequence}</option>)}
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend>Texture</legend>
            <Question label="La terre forme-t-elle une boule ?" champ={champ('boule')} />
            <Question label="Forme-t-elle un ruban ?" champ={champ('ruban')} />
            <label>Longueur du ruban (cm)<input inputMode="decimal" {...champ('rubanCm')} /></label>
            <Question label="Au toucher" champ={champ('toucher')}
              options={[['rugueux', 'Rugueuse (on sent des grains)'], ['doux', 'Douce (comme de la farine)'], ['neutre', 'Ni l\'un ni l\'autre']]} />
            <label>Bocal : sable (cm)<input inputMode="decimal" {...champ('bocalSableCm')} /></label>
            <label>Bocal : limon (cm)<input inputMode="decimal" {...champ('bocalLimonCm')} /></label>
            <label>Bocal : argile (cm)<input inputMode="decimal" {...champ('bocalArgileCm')} /></label>
          </fieldset>
          <fieldset>
            <legend>pH</legend>
            <label>pH mesuré<input inputMode="decimal" {...champ('ph')} /></label>
            <Question label="Mesuré avec" champ={champ('phMethode')} options={[['kit', 'Un kit'], ['labo', 'Un laboratoire']]} />
            <Question label="La terre mousse-t-elle au vinaigre ?" champ={champ('vinaigre')} />
          </fieldset>
          <fieldset>
            <legend>Drainage</legend>
            <Question label="Test fait" champ={champ('drainageMethode')} options={[['trou30', 'Trou de 30 cm'], ['fosse60', 'Fosse de 60 cm']]} />
            <label>Baisse du niveau (cm)<input inputMode="decimal" {...champ('baisseCm')} /></label>
            <label>En combien d&apos;heures<input inputMode="decimal" {...champ('dureeH')} /></label>
            <Question label="Reste-t-il de l'eau après 24 h ?" champ={champ('eauApres24h')} />
            <Question label="Eau apparue en une nuit (nappe haute) ?" champ={champ('nappeHaute')} />
            <Question label="Couche imperméable sous la terre ?" champ={champ('coucheImpermeable')} />
          </fieldset>
          <label className="notes-sol">Notes<textarea rows={2} {...champ('notes')} /></label>
          <div className="actions-sol">
            <button type="submit" className="btn-primary small">Enregistrer</button>
            {editId && <button type="button" className="btn-secondary small" onClick={annuler}>Annuler</button>}
          </div>
          {erreur && <p className="field-error" role="alert">{erreur}</p>}
        </form>
      </section>

      <section aria-labelledby="titre-diagnostics">
        <h3 id="titre-diagnostics">Diagnostics notés</h3>
        {diagnostics.length === 0 && <p className="panel-empty">Aucun diagnostic noté.</p>}
        {diagnostics.map(d => {
          const conseils = conseilsSol(d)
          const titre = `${nomZone(d.zone)}, ${dateFr(d.date)}`
          return (
            <article key={d.id} className="fiche-sol" aria-labelledby={`diag-${d.id}`}>
              <div className="fiche-sol-tete">
                <h4 id={`diag-${d.id}`}>{titre}</h4>
                <button className="btn-icon" aria-label={`Modifier le diagnostic ${titre}`} title="Modifier" onClick={() => modifier(d)}><Pencil size={13} aria-hidden="true" /></button>
                <button className="btn-icon danger" aria-label={`Supprimer le diagnostic ${titre}`} title="Supprimer" onClick={() => supprimer(d)}><Trash2 size={13} aria-hidden="true" /></button>
              </div>
              <Lectures d={d} />
              {conseils.length > 0 && (
                <>
                  <h5>Pour les planches</h5>
                  <ul>{conseils.map(c => <li key={c.cle} className="small">{c.texte} <Cite id={c.source} /></li>)}</ul>
                </>
              )}
              {d.notes && <p className="small muted">Notes : {d.notes}</p>}
            </article>
          )
        })}
      </section>
    </div>
  )
}
