import { useId } from 'react'
import { useApp } from '../../AppContext'
import { GROUPES, fruitiersLivres, ficheDeLEssence } from '../../catalogue/fruitiers'
import FicheFruitier from './FicheFruitier'

// ─── Page Fruitiers et vivaces (CDC F2.9, #36) ────────────────────────────────

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')

function Groupe({ titre, fiches }) {
  const id = useId()
  return (
    <section className="groupe-sante" aria-labelledby={id}>
      <h3 id={id}>{titre}</h3>
      {fiches.map(f => <FicheFruitier key={f.cle} fiche={f} />)}
    </section>
  )
}

function VosArbres({ arbres, fiches }) {
  const id = useId()
  if (!arbres?.length) return null
  return (
    <section className="groupe-sante" aria-labelledby={id}>
      <h3 id={id}>Vos arbres du plan</h3>
      <ul className="small">
        {arbres.map(a => {
          const fiche = ficheDeLEssence(a.essence, fiches)
          return (
            <li key={a.id}>
              {a.essence || 'Arbre sans essence'} : {fiche ? `fiche ${fiche.nom} ci-dessous` : 'aucune fiche'}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function FruitiersPage() {
  const { arbres } = useApp()
  const { fiches } = fruitiersLivres()
  return (
    <div className="page-calendrier page-sante">
      <h2>Fruitiers et vivaces</h2>
      <p className="muted small">
        Taille, espacement et récolte des arbres fruitiers, petits fruits et aromatiques vivaces.
        Chaque valeur porte son niveau de preuve et renvoie à la page lue. Les sources sont
        britanniques ou belges : dans le sud de la France, les récoltes viennent plus tôt.
      </p>
      <VosArbres arbres={arbres} fiches={fiches} />
      {Object.entries(GROUPES).map(([groupe, titre]) => (
        <Groupe key={groupe} titre={titre} fiches={fiches.filter(f => f.groupe === groupe).sort(parNom)} />
      ))}
    </div>
  )
}
