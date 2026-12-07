import { useLiveQuery } from 'dexie-react-hooks'
import { RISQUES, dateGelRetenue, formaterJourMois, lireGelEnregistre } from '../../gel'

// À placer sur tout écran qui dépend de la date de gel (CDC F1.7) : il la rappelle, ou
// invite à la saisir quand elle manque. Rien n'est supposé.
export default function RappelGel({ onSaisir }) {
  const gel = useLiveQuery(lireGelEnregistre, [], false)
  if (gel === false) return null
  const date = dateGelRetenue(gel)
  if (date) {
    return <p className="muted small">Votre date de dernière gelée retenue : {formaterJourMois(date)} ({RISQUES[gel.risque]}).</p>
  }
  return (
    <div className="info-badge rappel-gel">
      <p className="small">Date de dernière gelée non renseignée : les dates de semis ne peuvent pas être calculées.</p>
      <button type="button" className="btn-secondary small" onClick={onSaisir}>Saisir ma date de gel</button>
    </div>
  )
}
