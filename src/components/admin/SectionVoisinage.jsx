import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Save } from 'lucide-react'
import { lireDistanceVoisinage, enregistrerDistanceVoisinage } from '../../cultures'
import { BORNES, lireNombre } from '../../saisie'

// Distance à partir de laquelle deux planches sont « voisines » (alerte d'association, #12)
function Formulaire({ distance }) {
  const [texte, setTexte] = useState(String(distance))
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  async function enregistrer(ev) {
    ev.preventDefault()
    const r = lireNombre(texte, BORNES.voisinageCm)
    if (!r.ok) { setErreur(r.message); setMessage(''); return }
    setErreur('')
    await enregistrerDistanceVoisinage(r.valeur)
    setMessage('Distance enregistrée.')
  }

  return (
    <form className="admin-fields" onSubmit={enregistrer} noValidate>
      <p className="muted small">
        Deux planches sont voisines quand leurs bords, sur le plan, sont à cette distance au plus. Les
        alertes d&apos;association les prennent alors en compte. À régler selon votre jardin : ce n&apos;est
        pas une portée d&apos;effet démontrée entre les plantes.
      </p>
      <label>Distance de voisinage (cm)
        <input inputMode="numeric" value={texte} onChange={e => { setTexte(e.target.value); setMessage('') }} />
      </label>
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      {message && <p className="small" role="status">{message}</p>}
      <div className="admin-actions">
        <button type="submit" className="btn-primary"><Save size={14} aria-hidden="true"/> Enregistrer la distance</button>
      </div>
    </form>
  )
}

export default function SectionVoisinage() {
  const distance = useLiveQuery(lireDistanceVoisinage)
  if (distance === undefined) return null
  return (
    <section className="section-gel" aria-labelledby="titre-voisinage">
      <h3 id="titre-voisinage">Planches voisines</h3>
      <Formulaire distance={distance} />
    </section>
  )
}
