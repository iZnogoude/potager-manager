// Zones et secteurs (CDC F2.6) : démarche de conception permacole (Mollison, Holmgren).
// Zone = fréquence de visite d'un élément ; secteur = ce qui traverse le terrain sans qu'on
// le contrôle. Le jardinier note ce qu'il observe : rien n'est calculé ni deviné.

export const ZONES = [
  { numero: 0, frequence: 'permanente', exemples: 'la maison' },
  { numero: 1, frequence: 'quotidienne', exemples: 'salades, aromatiques, semis' },
  { numero: 2, frequence: 'tous les quelques jours', exemples: 'planches principales, poulailler' },
  { numero: 3, frequence: 'hebdomadaire ou moins', exemples: 'verger, grandes cultures' },
  { numero: 4, frequence: 'saisonnière', exemples: 'bois, prairie gérée' },
  { numero: 5, frequence: 'jamais', exemples: 'zone sauvage, refuge' },
]

export const libelleZone = numero => {
  const z = ZONES.find(x => x.numero === numero)
  return z ? `Zone ${z.numero} — visite ${z.frequence} (${z.exemples})` : null
}

export const TYPES_SECTEUR = [
  { cle: 'vent', libelle: 'Vent dominant', couleur: '#a5b4fc' },
  { cle: 'soleil', libelle: 'Course du soleil', couleur: '#facc15' },
  { cle: 'ruissellement', libelle: 'Ruissellement', couleur: '#38bdf8' },
  { cle: 'gel', libelle: 'Creux de gel', couleur: '#e0f2fe' },
]

// Caps en degrés depuis le nord, dans le sens des aiguilles d'une montre
export const DIRECTIONS = [
  { cap: 0, libelle: 'Nord', de: 'du nord', vers: 'vers le nord', a: 'au nord' },
  { cap: 45, libelle: 'Nord-est', de: 'du nord-est', vers: 'vers le nord-est', a: 'au nord-est' },
  { cap: 90, libelle: 'Est', de: 'de l’est', vers: 'vers l’est', a: 'à l’est' },
  { cap: 135, libelle: 'Sud-est', de: 'du sud-est', vers: 'vers le sud-est', a: 'au sud-est' },
  { cap: 180, libelle: 'Sud', de: 'du sud', vers: 'vers le sud', a: 'au sud' },
  { cap: 225, libelle: 'Sud-ouest', de: 'du sud-ouest', vers: 'vers le sud-ouest', a: 'au sud-ouest' },
  { cap: 270, libelle: 'Ouest', de: 'de l’ouest', vers: 'vers l’ouest', a: 'à l’ouest' },
  { cap: 315, libelle: 'Nord-ouest', de: 'du nord-ouest', vers: 'vers le nord-ouest', a: 'au nord-ouest' },
]

export const RAYON_DEFAUT_M = 2 // taille du dessin sur le plan

const direction = cap => DIRECTIONS.find(d => d.cap === cap)

export const nomSecteur = s => TYPES_SECTEUR.find(t => t.cle === s.type)?.libelle ?? 'Secteur'

export function decrireSecteur(s) {
  if (s.type === 'gel') return `Rayon ${(s.rayonM ?? RAYON_DEFAUT_M).toLocaleString('fr-FR')} m`
  if (s.type === 'soleil') {
    const lever = direction(s.lever), coucher = direction(s.coucher)
    return lever && coucher ? `Se lève ${lever.a}, se couche ${coucher.a}` : 'Lever et coucher à préciser'
  }
  const d = direction(s.direction)
  if (!d) return 'Direction à préciser'
  return s.type === 'vent' ? `Vient ${d.de}` : `S’écoule ${d.vers}`
}

/** Vecteur unitaire, à l'écran (y vers le bas), d'un cap sur un plan dont le nord est tourné de `nord`°. */
export function vecteur(cap, nord) {
  const a = (cap + (Number(nord) || 0)) * Math.PI / 180
  return { x: Math.sin(a), y: -Math.cos(a) }
}
