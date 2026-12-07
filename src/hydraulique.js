// Hydraulique gravitaire : pression disponible entre une cuve et une planche.
//
// Principe physique : 1 m de colonne d'eau = 0,0981 bar (ρ·g·h, soit 9,81 kPa par mètre).
// La pression disponible à une planche est celle du dénivelé entre le niveau d'eau de la
// cuve et la planche arrosée (CDC F0.2). Aucun seuil écrit dans le code : le contrôle du
// matériel (F1.11) compare avec le minimum et le maximum saisis depuis sa fiche.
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

// ─── contrôle du matériel raccordé (CDC F1.11) ───────────────────────────────

const nombreFr = (v, decimales) => v.toFixed(decimales).replace('.', ',')
const barSaisi = v => `${String(v).replace('.', ',')} bar`
const saisi = v => typeof v === 'number' && Number.isFinite(v)

/** Dénivelé qui manque pour atteindre `minBar`, en m, arrondi au dixième supérieur. */
function denivele(minBar, disponibleBar) {
  return nombreFr(Math.ceil(((minBar - disponibleBar) / BAR_PAR_METRE) * 10 - 1e-9) / 10, 1)
}

function juger(disponible, min, max) {
  if (disponible === null || !saisi(min)) return 'inconnu'
  // tolérance d'arrondi : 1 m d'eau doit satisfaire un minimum de 0,0981 bar
  if (disponible < min - 1e-9) return 'sous-minimum'
  if (saisi(max) && disponible > max + 1e-9) return 'au-dessus-maximum'
  return 'ok'
}

/**
 * Compare la pression d'une planche (résultat de `calculerPressionPlanche`) avec le
 * minimum et le maximum saisis pour un matériel, cuve presque vide et cuve pleine.
 *
 * @param {object} pression
 * @param {{pressionMinBar?: number, pressionMaxBar?: number}} materiel
 * @returns {{
 *   vide: 'ok' | 'sous-minimum' | 'au-dessus-maximum' | 'inconnu',
 *   pleine: 'ok' | 'sous-minimum' | 'au-dessus-maximum' | 'inconnu',
 *   alerte: boolean,
 *   explication: string | null, // null quand tout va bien
 * }}
 */
export function controlerMateriel(pression, materiel) {
  const { pressionMinBar: min, pressionMaxBar: max } = materiel
  const vide = juger(pression.videBar, min, max)
  const pleine = juger(pression.pleineBar, min, max)
  const alerte = [vide, pleine].some(v => v === 'sous-minimum' || v === 'au-dessus-maximum')
  return { vide, pleine, alerte, explication: expliquer(pression, min, max, vide, pleine) }
}

function expliquer(pression, min, max, vide, pleine) {
  if (pression.statut !== 'ok') return decrirePression(pression)
  if (!saisi(min)) return 'Saisissez la pression minimale de la fiche de ce matériel pour la contrôler.'
  const dispo = bar => `${nombreFr(bar, 3)} bar`
  const phrases = []
  if (pleine === 'sous-minimum') {
    phrases.push(`Pression insuffisante même cuve pleine : ${dispo(pression.pleineBar)} disponibles, ${barSaisi(min)} demandés. `
      + `Il manque au moins ${denivele(min, pression.pleineBar)} m de dénivelé : surélever la cuve ou choisir un matériel prévu pour une pression plus basse.`)
  } else if (vide === 'sous-minimum') {
    phrases.push(`Pression insuffisante quand la cuve se vide : ${dispo(pression.videBar)} cuve presque vide, ${barSaisi(min)} demandés. `
      + `Pour tenir jusqu'au fond, surélever la cuve d'au moins ${denivele(min, pression.videBar)} m.`)
    if (pleine === 'inconnu') phrases.push('Renseignez la hauteur de la cuve pour juger le cas cuve pleine.')
  } else if (pleine === 'inconnu') {
    phrases.push('Renseignez la hauteur de la cuve pour juger le cas cuve pleine.')
  }
  const haute = pleine === 'au-dessus-maximum' ? pression.pleineBar : vide === 'au-dessus-maximum' ? pression.videBar : null
  if (haute !== null) {
    phrases.push(`Pression trop forte : ${dispo(haute)} disponibles, ${barSaisi(max)} au plus pour ce matériel.`)
  }
  return phrases.join(' ') || null
}
