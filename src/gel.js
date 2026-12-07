// Date de gel du terrain (CDC F1.7). Saisie par le jardinier, jamais supposée : sans elle,
// pas de calendrier calculé. Gardée dans les réglages (clé `gel`), donc dans l'export :
//   { derniere: { mediane: 'MM-JJ'|null, quintile: 'MM-JJ'|null },
//     premiere: 'MM-JJ'|null, risque: 'mediane'|'quintile' }
// `derniere` : dernière gelée de printemps ; `premiere` : première gelée d'automne ;
// `risque` : la date de dernière gelée retenue pour les calculs.
import { getSetting, setSetting } from './db/database.js'

export const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

export const RISQUES = {
  mediane: '1 année sur 2 avec une gelée plus tardive',
  quintile: '1 année sur 5 avec une gelée plus tardive',
}

// Le 29 février est écarté : la date doit exister chaque année
const JOURS_DU_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const deux = n => String(n).padStart(2, '0')

// { jour, mois } (textes) → { ok, valeur: 'MM-JJ'|null } ou { ok: false, message }
function lireJourMois({ jour, mois }, libelle) {
  if (jour === '' && mois === '') return { ok: true, valeur: null }
  const j = Number(jour)
  const m = Number(mois)
  if (jour === '' || mois === '') return { ok: false, message: `${libelle} : choisir le jour et le mois.` }
  if (!Number.isInteger(j) || !Number.isInteger(m) || m < 1 || m > 12 || j < 1 || j > JOURS_DU_MOIS[m - 1]) {
    return { ok: false, message: `${libelle} : cette date n'existe pas chaque année.` }
  }
  return { ok: true, valeur: `${deux(m)}-${deux(j)}` }
}

/** Contrôle la saisie : { mediane, quintile, premiere: {jour, mois}, risque }. */
export function lireGel(saisie) {
  const lues = {}
  for (const [champ, libelle] of [
    ['mediane', 'Dernière gelée (1 année sur 2)'],
    ['quintile', 'Dernière gelée (1 année sur 5)'],
    ['premiere', "Première gelée d'automne"],
  ]) {
    const r = lireJourMois(saisie[champ], libelle)
    if (!r.ok) return r
    lues[champ] = r.valeur
  }
  const { mediane, quintile, premiere } = lues
  const { risque } = saisie
  if (!lues[risque]) {
    return { ok: false, message: `Saisir la date de dernière gelée du risque choisi (${RISQUES[risque]}).` }
  }
  if (mediane && quintile && quintile < mediane) {
    return {
      ok: false,
      message: 'La date « 1 année sur 5 » tombe plus tard que la date « 1 année sur 2 » : vérifier les deux dates.',
    }
  }
  return { ok: true, valeur: { derniere: { mediane, quintile }, premiere, risque } }
}

/** Date de dernière gelée qui sert aux calculs ('MM-JJ'), ou null si elle n'est pas saisie. */
export function dateGelRetenue(gel) {
  return gel?.derniere?.[gel.risque] ?? null
}

/** « 15 avril », « 1er mai » ; « non renseigné » sans date. */
export function formaterJourMois(date) {
  if (!date) return 'non renseigné'
  const [m, j] = date.split('-').map(Number)
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}`
}

export const lireGelEnregistre = () => getSetting('gel')
export const enregistrerGel = gel => setSetting('gel', gel)
