// Conception des planches (CDC F1.8) : repères et quantités à prévoir selon le type et
// les dimensions. Les valeurs viennent de src/data/planches.json (RHS) ; butte et lasagne
// sont des traditions : aucune quantité de construction n'est calculée pour elles.
import R from './data/planches.json'

export const TYPES_PLANCHE = [
  { cle: 'pleine-terre', libelle: 'Pleine terre sans travail du sol', niveau: 'reconnu' },
  { cle: 'bac', libelle: 'Bac surélevé', niveau: 'reconnu' },
  { cle: 'lasagne', libelle: 'Lasagne', niveau: 'tradition' },
  { cle: 'butte', libelle: 'Butte', niveau: 'tradition' },
]

const nombre = n => n.toLocaleString('fr-FR')
const metres = cm => `${nombre(cm / 100)} m`

const REPERES = {
  'pleine-terre': {
    textes: ['Carton puis compost posés sur le sol, sans le retourner ; ensuite un apport de compost chaque fin d\'hiver.'],
    sources: ['rhs-no-dig'],
  },
  bac: {
    textes: [`Remplir à ${R.bac.sousLeBordCm} cm du bord et laisser tasser quelques semaines. Un bac sèche plus vite : arroser plus souvent.`],
    sources: ['rhs-bac'],
  },
  lasagne: {
    textes: ['Méthode de tradition, non démontrée. Faute de source lue pour ses épaisseurs, aucune quantité de construction n\'est calculée.'],
    sources: [],
  },
  butte: {
    textes: ['Méthode de tradition, non démontrée : aucune étude publiée. La butte s\'affaisse en se décomposant. Aucune quantité de construction n\'est calculée.'],
    sources: ['wsu-butte'],
  },
}

// 1 m² sur 1 cm d'épaisseur = 10 L
const litres = (m2, cm) => Math.round(m2 * cm * 10)

function quantites(type, m2, profondeurCm) {
  const couche = (cle, libelle, min, max, source) => ({ cle, libelle, minL: litres(m2, min), maxL: litres(m2, max), source })
  const liste = []
  if (type === 'pleine-terre') {
    const { min, max } = R.compostCreationCm
    liste.push(couche('compost-creation', `Compost la première année (${min} à ${max} cm)`, min, max, 'rhs-no-dig'))
    liste.push(couche('compost-annuel', `Compost les années suivantes (environ ${R.compostAnnuelCm} cm)`, R.compostAnnuelCm, R.compostAnnuelCm, 'rhs-no-dig'))
  }
  if (type === 'bac' && profondeurCm > R.bac.sousLeBordCm) {
    const hauteur = profondeurCm - R.bac.sousLeBordCm
    const total = R.bac.parts.reduce((s, p) => s + p.parts, 0)
    const melange = couche('melange', `Mélange de remplissage (${nombre(hauteur)} cm de haut)`, hauteur, hauteur, 'rhs-bac')
    melange.parts = R.bac.parts.map(p => ({ ...p, litres: litres(m2, hauteur * p.parts / total) }))
    liste.push(melange)
  }
  const { min, max } = R.paillisCm
  liste.push(couche('paillis', `Paillis organique (${nombre(min)} à ${nombre(max)} cm)`, min, max, 'rhs-paillage'))
  return liste
}

function alerteLargeur(type, largeurCm, longueurCm) {
  const petitCote = Math.min(largeurCm, longueurCm)
  const max = type === 'bac' ? R.bac.largeurMaxCm : R.largeurMaxCm
  if (!(petitCote > max)) return null
  return `Planche large de ${metres(petitCote)} : au-delà d'environ ${metres(max)}, difficile d'atteindre le milieu sans marcher dessus (RHS).`
}

/**
 * Conseils pour une planche { type?, largeurCm, longueurCm, profondeurCm? } :
 * { niveau, reperes, sources, quantites: [{ cle, libelle, minL, maxL, source, parts? }],
 *   manque, alerteLargeur }.
 */
export function conseilPlanche({ type, largeurCm, longueurCm, profondeurCm }) {
  const largeur = Number(largeurCm), longueur = Number(longueurCm), profondeur = Number(profondeurCm)
  const m2 = largeur > 0 && longueur > 0 ? largeur * longueur / 10000 : 0
  const infos = TYPES_PLANCHE.find(t => t.cle === type)
  return {
    niveau: infos?.niveau ?? null,
    reperes: REPERES[type]?.textes ?? [],
    sources: [...(REPERES[type]?.sources ?? []), 'rhs-no-dig'].filter((s, i, a) => a.indexOf(s) === i),
    allees: `Largeur d'environ ${metres(R.largeurMaxCm)} pour ne jamais marcher dessus, allées d'environ ${R.alleeCm} cm.`,
    quantites: m2 ? quantites(type, m2, profondeur) : [],
    manque: type === 'bac' && !(profondeur > R.bac.sousLeBordCm) ? 'Renseigner la profondeur du bac pour calculer le mélange.' : null,
    alerteLargeur: alerteLargeur(type, largeur, longueur),
  }
}
