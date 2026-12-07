// Calendrier cultural (CDC F1.3) : dates calculées depuis la date de dernière gelée du
// terrain et les écarts du catalogue. Ce que le catalogue ne rapporte pas à la gelée
// (température du sol, sol dégelé) n'est pas deviné : c'est signalé dans `manques`.
//
// Sur une culture, `dateSemis` et `datePlantation` (saisies) remplacent le calcul ;
// `decalages` { semisAbri, miseEnPlace, recolte } décale les dates calculées, en jours ;
// `mode` retient la façon de mettre en place quand le catalogue en propose plusieurs.
import { dateGelRetenue } from './gel.js'

export function ajouterJours(iso, jours) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + jours)
  return d.toISOString().slice(0, 10)
}

const decaler = (periode, jours) => ({
  ...periode, debut: ajouterJours(periode.debut, jours), fin: ajouterJours(periode.fin, jours),
})
const saisie = date => ({ debut: date, fin: date, saisie: true })

/**
 * Calendrier d'une plante (et d'une culture, s'il y en a une) pour une année :
 * { modes, mode, etapes: [{ cle, type, debut, fin, ouvert, saisie, decalage }], manques }.
 * Vide sans date de gel.
 */
export function calendrierCulture({ plante, culture = {}, gel, annee }) {
  const dateGel = dateGelRetenue(gel)
  const options = plante?.miseEnPlace?.options ?? []
  const modes = options.map(o => o.mode)
  const option = options.find(o => o.mode === culture.mode) ?? options[0]
  const mode = option?.mode ?? null
  const etapes = []
  const manques = []
  if (!dateGel) return { modes, mode, etapes, manques }
  if (!option) return { modes, mode, etapes, manques: ['Pas de dates de semis ou de plantation dans le catalogue.'] }

  const gelee = `${annee}-${dateGel}`
  const semaines = n => ajouterJours(gelee, Math.round(n * 7))
  const ajouter = (cle, type, calculee, dateSaisie) => {
    if (dateSaisie) etapes.push({ cle, type, ...saisie(dateSaisie) })
    else if (calculee) {
      const decalage = culture.decalages?.[cle] ?? 0
      etapes.push({ cle, type, ...decaler(calculee, decalage), decalage })
    }
    return etapes.find(e => e.cle === cle)
  }

  // Mise en place : repiquage, plantation ou semis en place
  const rel = option.semaines
  const ouvert = rel && (rel.max === null || rel.max === undefined)
  const miseEnPlace = rel && { debut: semaines(rel.min), fin: semaines(ouvert ? rel.min : rel.max), ouvert }

  // Semis sous abri : compté en semaines avant le repiquage
  const abri = plante.semisAbri?.semaines
  let semisAbri = null
  if (mode === 'repiquage') {
    const calculee = abri && miseEnPlace && {
      debut: ajouterJours(miseEnPlace.debut, -7 * (abri.max ?? abri.min)),
      fin: ajouterJours(miseEnPlace.fin, -7 * abri.min),
    }
    semisAbri = ajouter('semisAbri', 'semisAbri', calculee, culture.dateSemis)
  }

  const place = ajouter('miseEnPlace', mode, miseEnPlace, mode === 'semis' ? culture.dateSemis : culture.datePlantation)
  if (!place) {
    const quand = option.solMinC !== undefined ? `quand le sol atteint ${option.solMinC} °C` : 'dès que le sol est dégelé'
    manques.push(`Mise en place ${quand} : à saisir, elle ne se calcule pas depuis la gelée.`)
  }

  const r = plante.recolteJours
  if (!r) {
    manques.push('Durée jusqu\'à la récolte non renseignée.')
    return { modes, mode, etapes, manques }
  }
  const depart = r.depuis === 'semis' ? (mode === 'repiquage' ? semisAbri : place) : (mode === 'semis' ? null : place)
  if (!depart) {
    if (place) manques.push('Récolte non calculable : la source la compte depuis une étape sans date.')
    return { modes, mode, etapes, manques }
  }
  ajouter('recolte', 'recolte', {
    debut: ajouterJours(depart.debut, r.min),
    fin: ajouterJours(depart.fin, r.max ?? r.min),
    ouvert: depart.ouvert,
  })
  return { modes, mode, etapes, manques }
}
