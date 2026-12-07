// Assistant de création d'un potager (CDC F1.12, #24) : calculs purs.
import { describe, it, expect } from 'vitest'
import { plantsParCulture, plantsDePlanche, listeCourses, compatibiliteMateriel, etapesCreation } from './creation'

const espacement = (min, max) => ({ espacementCm: { min, max, source: 'csu-720' } })
const laitue = { id: 1, nom: 'Laitue', ...espacement(18, 23) }
const tomate = { id: 2, nom: 'Tomate', ...espacement(61, 61) }
const persil = { id: 3, nom: 'Persil' } // pas d'espacement dans le catalogue
const plantes = [laitue, tomate, persil]
const planche = { id: 10, nom: 'P1', largeurCm: 120, longueurCm: 300 }

describe('nombre de plants (espacement équidistant, grille carrée)', () => {
  it('compte une grille carrée sur toute la planche quand la plante y est seule', () => {
    const r = plantsParCulture({ culture: { planteId: 1 }, planche, plantes, seule: true })
    // 23 cm : 5 × 13 = 65 ; 18 cm : 6 × 16 = 96
    expect(r).toMatchObject({ min: 65, max: 96, base: 'planche', source: 'csu-720' })
  })

  it('un espacement unique donne un seul nombre', () => {
    const r = plantsParCulture({ culture: { planteId: 2 }, planche, plantes, seule: true })
    expect(r).toMatchObject({ min: 4, max: 4 }) // 1 × 4
  })

  it('avec une surface saisie, divise la surface par le carré de l’espacement', () => {
    const r = plantsParCulture({ culture: { planteId: 1, surfaceM2: 1 }, planche, plantes, seule: false })
    // 10000 / 23² = 18,9 → 18 ; 10000 / 18² = 30,8 → 30
    expect(r).toMatchObject({ min: 18, max: 30, base: 'surface' })
  })

  it('ne devine rien : espacement absent, surface inconnue, dimensions absentes', () => {
    expect(plantsParCulture({ culture: { planteId: 3 }, planche, plantes, seule: true })).toEqual({ manque: 'espacement' })
    expect(plantsParCulture({ culture: { planteId: 1 }, planche, plantes, seule: false })).toEqual({ manque: 'surface' })
    expect(plantsParCulture({ culture: { planteId: 1 }, planche: { id: 11 }, plantes, seule: true })).toEqual({ manque: 'dimensions' })
  })

  it('plantsDePlanche ne prend que la saison demandée', () => {
    const cultures = [
      { id: 1, plancheId: 10, planteId: 1, saison: 2027 },
      { id: 2, plancheId: 10, planteId: 2, saison: 2026 },
      { id: 3, plancheId: 99, planteId: 2, saison: 2027 },
    ]
    const r = plantsDePlanche({ planche, cultures, plantes, saison: 2027 })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ plante: laitue, plants: { min: 65, max: 96 } })
  })
})

describe('compatibilité du matériel (repères des modèles, jamais un verdict)', () => {
  const type = plages => ({ cle: 't', nom: 'T', plages })
  const plage = (minBar, maxBar) => ({ modele: 'M', minBar, maxBar, source: 's' })

  it('fonctionne cuve vide quand le minimum est sous la pression cuve vide', () => {
    expect(compatibiliteMateriel(type([plage(0.14, 1.03)]), { videBar: 0.2, pleineBar: 0.3 }).statut).toBe('fonctionne')
  })
  it('seulement cuve assez pleine quand le minimum est entre les deux', () => {
    expect(compatibiliteMateriel(type([plage(0.14, 1.03)]), { videBar: 0.1, pleineBar: 0.2 }).statut).toBe('cuve-pleine')
  })
  it('ne fonctionne pas quand le minimum dépasse la pression cuve pleine', () => {
    expect(compatibiliteMateriel(type([plage(1.38, 3.45)]), { videBar: 0.1, pleineBar: 0.2 }).statut).toBe('insuffisant')
  })
  it('au-dessus du maximum du modèle', () => {
    expect(compatibiliteMateriel(type([plage(0, 0.5)]), { videBar: 0.8, pleineBar: 0.9 }).statut).toBe('trop')
  })
  it('garde le meilleur des modèles repères', () => {
    const r = compatibiliteMateriel(type([plage(0.5, 2), plage(0.14, 0.55)]), { videBar: 0.2, pleineBar: 0.3 })
    expect(r.statut).toBe('fonctionne')
    expect(r.plage.minBar).toBe(0.14)
  })
  it('hauteur de cuve inconnue : seule la pression cuve vide compte', () => {
    expect(compatibiliteMateriel(type([plage(0.14, 1)]), { videBar: 0.1, pleineBar: null }).statut).toBe('insuffisant')
  })
  it('sans plage relevée', () => {
    expect(compatibiliteMateriel({ cle: 'oya', plages: [], sansPlage: '…' }, { videBar: 0.1, pleineBar: 0.2 }).statut).toBe('sans-plage')
  })
})

describe('liste de courses', () => {
  const niveaux = [{ id: 1, altitudeCm: 0 }, { id: 2, altitudeCm: 100 }]

  it('additionne compost, paillis, carton (pleine terre) et bois (bac), géométrie seule', () => {
    const planches = [
      { id: 1, nom: 'A', type: 'pleine-terre', largeurCm: 100, longueurCm: 200 },
      { id: 2, nom: 'B', type: 'bac', largeurCm: 100, longueurCm: 100, profondeurCm: 30 },
    ]
    const r = listeCourses({ planches, cuves: [], connexions: [], niveaux })
    const ligne = cle => r.materiaux.find(m => m.cle === cle)
    expect(ligne('compost-creation')).toMatchObject({ minL: 200, maxL: 300, source: 'rhs-no-dig' })
    expect(ligne('paillis')).toMatchObject({ minL: 150, maxL: 225 }) // 2 m² + 1 m²
    expect(ligne('melange')).toMatchObject({ minL: 250, maxL: 250, source: 'rhs-bac' })
    expect(ligne('melange').parts.map(p => p.litres)).toEqual([63, 42, 146])
    expect(ligne('carton')).toMatchObject({ m2: 2, planches: ['A'] })
    expect(ligne('bois')).toMatchObject({ m2: 1.2, planches: ['B'] }) // 4 m × 0,30 m
    expect(r.sansQuantite).toEqual([])
  })

  it('liste à part les planches sans quantité (type absent, tradition, profondeur manquante)', () => {
    const planches = [
      { id: 1, nom: 'Sans type', largeurCm: 100, longueurCm: 100 },
      { id: 2, nom: 'Butte', type: 'butte', largeurCm: 100, longueurCm: 100 },
      { id: 3, nom: 'Bac', type: 'bac', largeurCm: 100, longueurCm: 100 },
    ]
    const r = listeCourses({ planches, cuves: [], connexions: [], niveaux })
    expect(r.sansQuantite.map(s => [s.planche.nom, s.raison])).toEqual([
      ['Sans type', 'type'], ['Butte', 'tradition'], ['Bac', 'profondeur'],
    ])
    expect(r.materiaux.find(m => m.cle === 'bois')).toBeUndefined()
  })

  it('classe le matériel d’arrosage par planche raccordée, selon sa pression', () => {
    const planches = [
      { id: 1, nom: 'Basse', niveauId: 1, largeurCm: 100, longueurCm: 100 },
      { id: 2, nom: 'Isolée', niveauId: 1, largeurCm: 100, longueurCm: 100 },
    ]
    // Cuve sur le niveau à 100 cm, support 0, haute de 100 cm : 0,098 à 0,196 bar
    const cuves = [{ id: 5, nom: 'C', niveauId: 2, hauteurSupportCm: 0, hauteurCuveCm: 100 }]
    const connexions = [{ sourceType: 'cuve', sourceId: 5, cibleType: 'planche', cibleId: 1 }]
    const r = listeCourses({ planches, cuves, connexions, niveaux })
    const basse = r.arrosage.find(a => a.planche.nom === 'Basse')
    expect(basse.pression.videBar).toBeCloseTo(0.0981)
    expect(basse.pression.pleineBar).toBeCloseTo(0.1962)
    const statut = cle => basse.types.find(t => t.type.cle === cle).statut
    expect(statut('goutte-a-goutte')).toBe('cuve-pleine')
    expect(statut('micro-aspersion')).toBe('insuffisant')
    expect(statut('oya')).toBe('sans-plage')
    expect(basse.filtre).toBe(true)
    expect(r.arrosage.find(a => a.planche.nom === 'Isolée')).toMatchObject({ pression: null, raison: 'non-raccordee' })
  })

  it('plusieurs cuves : la plus faible cuve vide et la plus forte cuve pleine', () => {
    const planches = [{ id: 1, nom: 'P', niveauId: 1 }]
    const cuves = [
      { id: 5, niveauId: 2, hauteurSupportCm: 0, hauteurCuveCm: 100 },
      { id: 6, niveauId: 2, hauteurSupportCm: 50, hauteurCuveCm: 100 },
    ]
    const connexions = [5, 6].map(id => ({ sourceType: 'cuve', sourceId: id, cibleType: 'planche', cibleId: 1 }))
    const { pression } = listeCourses({ planches, cuves, connexions, niveaux }).arrosage[0]
    expect(pression.videBar).toBeCloseTo(0.0981)
    expect(pression.pleineBar).toBeCloseTo(0.24525)
  })

  it('niveau inconnu : pression non calculée, jamais supposée', () => {
    const planches = [{ id: 1, nom: 'P' }]
    const cuves = [{ id: 5, niveauId: 2 }]
    const connexions = [{ sourceType: 'cuve', sourceId: 5, cibleType: 'planche', cibleId: 1 }]
    expect(listeCourses({ planches, cuves, connexions, niveaux }).arrosage[0]).toMatchObject({ pression: null, raison: 'niveau-planche-inconnu' })
  })
})

describe('étapes du parcours', () => {
  const base = {
    terrain: { nom: 'T', longueur: 20, largeur: 10 }, niveaux: [{ id: 1 }], cuves: [],
    secteurs: [], planches: [], diagnostics: [], cultures: [], saison: 2027,
  }
  const etat = (d, cle) => etapesCreation({ ...base, ...d }).find(e => e.cle === cle)

  it('suit l’ordre de la conception permacole', () => {
    expect(etapesCreation(base).map(e => e.cle)).toEqual(['terrain', 'observer', 'zones', 'sol', 'planches', 'plantes', 'courses'])
  })

  it('terrain fait dès qu’il a des dimensions et un niveau', () => {
    expect(etat({}, 'terrain').fait).toBe(true)
    expect(etat({ terrain: null }, 'terrain').fait).toBe(false)
  })

  it('observer : fait avec un secteur, signale les types non notés', () => {
    const e = etat({ secteurs: [{ type: 'soleil' }, { type: 'vent' }] }, 'observer')
    expect(e.fait).toBe(true)
    expect(e.manquants).toEqual(['ruissellement', 'gel'])
    expect(etat({}, 'observer').fait).toBe(false)
  })

  it('zones : planches sans zone', () => {
    const planches = [{ id: 1, nom: 'A', zone: 1 }, { id: 2, nom: 'B', zone: null }]
    expect(etat({ planches }, 'zones')).toMatchObject({ fait: false, manquants: ['B'] })
    expect(etat({ planches: [planches[0]] }, 'zones').fait).toBe(true)
    expect(etat({}, 'zones').fait).toBe(false)
  })

  it('sol : un diagnostic suffit', () => {
    expect(etat({ diagnostics: [{ id: 1 }] }, 'sol').fait).toBe(true)
  })

  it('planches : au moins une, toutes typées', () => {
    expect(etat({ planches: [{ id: 1, nom: 'A' }] }, 'planches')).toMatchObject({ fait: false, manquants: ['A'] })
    expect(etat({ planches: [{ id: 1, nom: 'A', type: 'bac' }] }, 'planches').fait).toBe(true)
  })

  it('plantes : chaque planche a une culture dans la saison', () => {
    const planches = [{ id: 1, nom: 'A' }, { id: 2, nom: 'B' }]
    const cultures = [{ plancheId: 1, saison: 2027 }, { plancheId: 2, saison: 2026 }]
    expect(etat({ planches, cultures }, 'plantes')).toMatchObject({ fait: false, manquants: ['B'] })
  })

  it('la liste de courses n’est jamais « faite » : elle se consulte', () => {
    expect(etat({}, 'courses').fait).toBe(null)
  })
})
