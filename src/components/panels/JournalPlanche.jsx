import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2, Plus } from 'lucide-react'
import { db } from '../../db/database'
import { TYPES, UNITES, aujourdhui, lireEntree } from '../../journal'

// ─── Onglet Journal d'une planche : saisie rapide (CDC F1.10, #14) ───────────

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')
const date = iso => iso.split('-').reverse().join('/')
const quantite = e => (e.quantite ? `${String(e.quantite).replace('.', ',')} ${UNITES[e.unite]}` : '')

export default function JournalPlanche({ planche }) {
  const donnees = useLiveQuery(async () => ({
    entrees: await db.journal.where('plancheId').equals(planche.id).toArray(),
    cultures: await db.cultures.where('plancheId').equals(planche.id).toArray(),
    plantes: await db.plantes.toArray(),
  }), [planche.id])
  const [saisie, setSaisie] = useState(() => ({
    type: 'semis', date: aujourdhui(), planteId: '', quantite: '', unite: 'kg', note: '',
  }))
  const [erreur, setErreur] = useState('')

  if (!donnees) return <p className="editor-hint">Chargement…</p>
  const { entrees, cultures, plantes } = donnees
  const nomPlante = id => plantes.find(p => p.id === id)?.nom ?? ''
  const cultivees = new Set(cultures.map(c => c.planteId))
  const options = liste => liste.sort(parNom).map(p => <option key={p.id} value={p.id}>{p.nom}</option>)
  const ici = plantes.filter(p => cultivees.has(p.id))
  const autres = plantes.filter(p => !cultivees.has(p.id) && !p.retiree)
  const triees = [...entrees].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)

  const champ = nom => ({ value: saisie[nom], onChange: e => setSaisie(s => ({ ...s, [nom]: e.target.value })) })

  async function noter(ev) {
    ev.preventDefault()
    const r = lireEntree(saisie)
    if (!r.ok) { setErreur(r.message); return }
    await db.journal.add({ ...r.valeur, plancheId: planche.id })
    // Saisie rapide : l'action, la date et la plante restent pour la ligne suivante
    setSaisie(s => ({ ...s, quantite: '', note: '' }))
    setErreur('')
  }

  return (
    <div className="editor-fields cultures-planche">
      <form className="editor-fields" onSubmit={noter} noValidate>
        <label>Action
          <select {...champ('type')}>
            {Object.entries(TYPES).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
          </select>
        </label>
        <label>Date<input type="date" max={aujourdhui()} {...champ('date')} /></label>
        <label>Plante
          <select {...champ('planteId')}>
            <option value="">Aucune</option>
            {ici.length > 0 && <optgroup label="Cultivées ici">{options(ici)}</optgroup>}
            <optgroup label="Autres plantes">{options(autres)}</optgroup>
          </select>
        </label>
        {saisie.type === 'recolte' && (
          <>
            <label>Quantité récoltée<input inputMode="decimal" {...champ('quantite')} /></label>
            <label>Unité
              <select {...champ('unite')}>
                {Object.entries(UNITES).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
              </select>
            </label>
          </>
        )}
        <label>Note<input {...champ('note')} /></label>
        {erreur && <p className="field-error" role="alert">{erreur}</p>}
        <button type="submit" className="btn-primary small"><Plus size={13} aria-hidden="true"/> Noter</button>
      </form>
      {triees.length === 0
        ? <p className="editor-hint">Rien de noté sur cette planche.</p>
        : (
          <ul className="liste-cultures">
            {triees.map(e => {
              const titre = [TYPES[e.type], nomPlante(e.planteId), quantite(e)].filter(Boolean).join(' · ')
              return (
                <li key={e.id}>
                  <div className="culture-ligne">
                    <span><strong>{date(e.date)}</strong> — {titre}</span>
                    <button type="button" className="btn-icon danger" aria-label={`Retirer l'entrée ${titre} du ${date(e.date)}`} title="Retirer"
                      onClick={() => db.journal.delete(e.id)}>
                      <Trash2 size={12} aria-hidden="true"/>
                    </button>
                  </div>
                  {e.note && <p className="muted">{e.note}</p>}
                </li>
              )
            })}
          </ul>
        )}
    </div>
  )
}
