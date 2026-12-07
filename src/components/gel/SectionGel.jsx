import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Save } from 'lucide-react'
import {
  MOIS, RISQUES, lireGel, dateGelRetenue, formaterJourMois, enregistrerGel, lireGelEnregistre,
} from '../../gel'

// ─── Saisie des dates de gel du terrain (CDC F1.7, #11) ──────────────────────

const NOMS = { mediane: '1 année sur 2', quintile: '1 année sur 5' }

const enSaisie = date => {
  if (!date) return { jour: '', mois: '' }
  const [mois, jour] = date.split('-').map(Number)
  return { jour: String(jour), mois: String(mois) }
}

function ChampDate({ libelle, valeur, onChange }) {
  return (
    <fieldset className="champ-gel">
      <legend>{libelle}</legend>
      <select aria-label={`${libelle} : jour`} value={valeur.jour} onChange={e => onChange({ ...valeur, jour: e.target.value })}>
        <option value="">Jour</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
      <select aria-label={`${libelle} : mois`} value={valeur.mois} onChange={e => onChange({ ...valeur, mois: e.target.value })}>
        <option value="">Mois</option>
        {MOIS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
    </fieldset>
  )
}

function Formulaire({ gel }) {
  const [saisie, setSaisie] = useState(() => ({
    mediane: enSaisie(gel?.derniere?.mediane),
    quintile: enSaisie(gel?.derniere?.quintile),
    premiere: enSaisie(gel?.premiere),
    risque: gel?.risque ?? 'mediane',
  }))
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const maj = champ => valeur => { setSaisie(s => ({ ...s, [champ]: valeur })); setMessage('') }

  async function enregistrer(ev) {
    ev.preventDefault()
    const r = lireGel(saisie)
    if (!r.ok) { setErreur(r.message); setMessage(''); return }
    setErreur('')
    await enregistrerGel(r.valeur)
    setMessage(`Enregistré. Date de dernière gelée retenue : ${formaterJourMois(dateGelRetenue(r.valeur))}.`)
  }

  return (
    <form className="admin-fields" onSubmit={enregistrer} noValidate>
      <p className="muted small">
        Ces dates commandent le calendrier des semis. Saisissez celles que vous observez chez vous ou
        celles de la station météo la plus proche. L&apos;application ne les devine pas. « 1 année sur 5 »
        veut dire : une année sur 5, il gèle encore après cette date.
      </p>
      <ChampDate libelle="Dernière gelée, 1 année sur 2" valeur={saisie.mediane} onChange={maj('mediane')} />
      <ChampDate libelle="Dernière gelée, 1 année sur 5" valeur={saisie.quintile} onChange={maj('quintile')} />
      <fieldset className="champ-gel champ-gel-risque">
        <legend>Risque accepté</legend>
        {Object.keys(RISQUES).map(cle => (
          <label key={cle} className="toggle-label">
            <input type="radio" name="risque-gel" checked={saisie.risque === cle} onChange={() => maj('risque')(cle)} />
            Retenir la date « {NOMS[cle]} »{cle === 'quintile' ? ' (conseillé pour les plantes frileuses)' : ''}
          </label>
        ))}
      </fieldset>
      <ChampDate libelle="Première gelée d'automne" valeur={saisie.premiere} onChange={maj('premiere')} />
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      {message && <p className="small" role="status">{message}</p>}
      <div className="admin-actions">
        <button type="submit" className="btn-primary"><Save size={14} aria-hidden="true"/> Enregistrer les dates de gel</button>
      </div>
    </form>
  )
}

export default function SectionGel() {
  // `false` : lecture en cours (différent de « rien d'enregistré »)
  const gel = useLiveQuery(lireGelEnregistre, [], false)
  if (gel === false) return null
  return (
    <section className="section-gel" aria-labelledby="titre-gel">
      <h3 id="titre-gel">Dates de gel</h3>
      <Formulaire gel={gel} />
    </section>
  )
}
