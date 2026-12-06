// Hydraulique gravitaire : pression disponible entre une cuve et une planche.
//
// Principe physique : 1 m de colonne d'eau = 0,0981 bar (ρ·g·h, soit 9,81 kPa par mètre).
// La pression disponible à une planche est celle du dénivelé entre le niveau d'eau de la
// cuve et la planche arrosée (CDC F0.2). Aucun seuil « suffisant / insuffisant » ici :
// la comparaison avec le matériel branché relève de F1.11.
//
// Toutes les altitudes sont en cm. Une donnée absente donne `null`, jamais une valeur
// supposée.

export const BAR_PAR_METRE = 0.0981

function altitudeNiveau(id, niveaux) {
  if (id === null || id === undefined || id === '') return null
  const n = niveaux.find(n => n.id === Number(id))
  return n && Number.isFinite(n.altitudeCm) ? n.altitudeCm : null
}

function enBar(denivele) {
  return (denivele / 100) * BAR_PAR_METRE
}

/**
 * Pression disponible à une planche alimentée par une cuve.
 *
 * @param {{cuve: object, planche: object, niveaux: object[]}} entree
 * @returns {{
 *   statut: 'ok' | 'niveau-cuve-inconnu' | 'niveau-planche-inconnu',
 *   videBar: number | null,    // cuve presque vide : niveau d'eau au fond de la cuve
 *   pleineBar: number | null,  // cuve pleine : null si la hauteur de la cuve est inconnue
 *   ecoulementPossible: boolean | null, // l'eau peut-elle couler cuve pleine ?
 * }}
 */
export function calculerPressionPlanche({ cuve, planche, niveaux }) {
  const altCuve = altitudeNiveau(cuve.niveauId, niveaux)
  if (altCuve === null) return resultatVide('niveau-cuve-inconnu')
  const altPlanche = altitudeNiveau(planche.niveauId, niveaux)
  if (altPlanche === null) return resultatVide('niveau-planche-inconnu')

  const fond = altCuve + (Number(cuve.hauteurSupportCm) || 0)
  const videBar = enBar(fond - altPlanche)

  const hauteurCuve = Number(cuve.hauteurCuveCm)
  const hauteurConnue = cuve.hauteurCuveCm !== undefined && cuve.hauteurCuveCm !== null
    && cuve.hauteurCuveCm !== '' && Number.isFinite(hauteurCuve) && hauteurCuve > 0
  const pleineBar = hauteurConnue ? enBar(fond + hauteurCuve - altPlanche) : null

  return {
    statut: 'ok',
    videBar,
    pleineBar,
    ecoulementPossible: (pleineBar ?? videBar) > 0,
  }
}

function resultatVide(statut) {
  return { statut, videBar: null, pleineBar: null, ecoulementPossible: null }
}

/** Texte lisible pour un résultat de `calculerPressionPlanche`. */
export function decrirePression(r) {
  if (r.statut === 'niveau-cuve-inconnu') return 'Niveau de la cuve non renseigné'
  if (r.statut === 'niveau-planche-inconnu') return 'Niveau de la planche non renseigné'
  const f = (b) => `${b.toFixed(3)} bar`
  const vide = `cuve presque vide : ${f(r.videBar)}`
  const pleine = r.pleineBar === null
    ? 'cuve pleine : hauteur de la cuve non renseignée'
    : `cuve pleine : ${f(r.pleineBar)}`
  const note = r.ecoulementPossible ? '' : ' — planche plus haute que la cuve : pas d\'écoulement par gravité'
  return `${vide} · ${pleine}${note}`
}
