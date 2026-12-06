import Dexie from 'dexie'

// ─── schéma ──────────────────────────────────────────────────────────────────
// Une entrée par version, jamais réécrite : un changement de schéma ajoute une version
// (avec sa fonction `upgrade` si les données doivent être transformées). La même liste
// sert à la base de l'application et à la migration des fichiers de sauvegarde anciens
// (src/db/sauvegarde.js) : une migration ne s'écrit qu'une fois.
// Toute nouvelle table doit aussi recevoir sa règle de fusion dans sauvegarde.js.
export const SCHEMAS = [
  {
    version: 1,
    stores: {
      settings:    '++id, key',
      niveaux:     '++id, nom',
      planches:    '++id, niveauId, nom',
      arbres:      '++id, niveauId, essence',
      cuves:       '++id, niveauId',
      poulailler:  '++id',
      materielArrosage: '++id, type, actif',
      plantes:     '++id, nom, famille',
      associations: '++id, plante1Id, plante2Id',
      races:       '++id, nom',
      connexions:  '++id, sourceId, sourceType, cibleId, cibleType',
    },
  },
]

/** Déclare sur une base Dexie les versions de `schemas` jusqu'à `jusqua` incluse. */
export function declarerSchema(base, schemas = SCHEMAS, jusqua = Infinity) {
  for (const s of schemas) {
    if (s.version > jusqua) break
    const v = base.version(s.version).stores(s.stores)
    if (s.upgrade) v.upgrade(s.upgrade)
  }
  return base
}

export const db = declarerSchema(new Dexie('PotagerManagerV2'))

// ─── helpers settings ────────────────────────────────────────────────────────
export async function getSetting(key) {
  const row = await db.settings.where('key').equals(key).first()
  return row ? row.value : null
}

export async function setSetting(key, value) {
  const existing = await db.settings.where('key').equals(key).first()
  if (existing) {
    await db.settings.update(existing.id, { value })
  } else {
    await db.settings.add({ key, value })
  }
}

// ─── seed données par défaut ─────────────────────────────────────────────────
export async function seedDefaultData() {
  const alreadySeeded = await getSetting('seeded')
  if (alreadySeeded) return

  // Races de poules
  await db.races.bulkAdd([
    { nom: 'Gasconne', ponteJour: 0.55, adaptation: 'Excellent pour climat chaud/humide', rusticite: 5, description: 'Race locale du Sud-Ouest, très rustique' },
    { nom: 'Sussex', ponteJour: 0.70, adaptation: 'Bon pour tous climats', rusticite: 4, description: 'Bonne pondeuse, docile' },
    { nom: 'Marans', ponteJour: 0.60, adaptation: 'Bon pour climat tempéré/humide', rusticite: 4, description: 'Œufs brun foncé caractéristiques' },
    { nom: 'Coucou de Rennes', ponteJour: 0.65, adaptation: 'Excellent pour climat tempéré', rusticite: 5, description: 'Race bretonne très rustique' },
    { nom: 'Bresse', ponteJour: 0.65, adaptation: 'Bon pour climat tempéré', rusticite: 3, description: 'Qualité gastronomique reconnue' },
    { nom: 'Australorp', ponteJour: 0.80, adaptation: 'Excellent pour tous climats', rusticite: 4, description: 'Excellente pondeuse' },
    { nom: 'Leghorn', ponteJour: 0.85, adaptation: 'Préfère le chaud et sec', rusticite: 3, description: 'Pondeuse prolif ique, race légère' },
    { nom: 'Wyandotte', ponteJour: 0.60, adaptation: 'Excellent pour climat froid', rusticite: 5, description: 'Très résistante au froid' },
  ])

  // Plantes de base
  await db.plantes.bulkAdd([
    { nom: 'Tomate', famille: 'Solanacée', semisDebut: 2, semisFin: 3, plantationDebut: 5, plantationFin: 5, recolteDebut: 7, recolteFin: 10, espacementCm: 60, hauteurCm: 150, solPH: '6-7', besoinsEau: 'élevé', association: [] },
    { nom: 'Carotte Chantenay', famille: 'Apiacée', semisDebut: 3, semisFin: 7, plantationDebut: null, plantationFin: null, recolteDebut: 6, recolteFin: 10, espacementCm: 5, hauteurCm: 30, solPH: '6-7', besoinsEau: 'moyen', notes: 'Adaptée sol argileux' },
    { nom: 'Courgette', famille: 'Cucurbitacée', semisDebut: 4, semisFin: 5, plantationDebut: 5, plantationFin: 6, recolteDebut: 6, recolteFin: 10, espacementCm: 80, hauteurCm: 60, solPH: '6-7', besoinsEau: 'élevé' },
    { nom: 'Haricot vert', famille: 'Fabacée', semisDebut: 4, semisFin: 7, plantationDebut: null, plantationFin: null, recolteDebut: 6, recolteFin: 9, espacementCm: 15, hauteurCm: 40, solPH: '6-7', besoinsEau: 'moyen' },
    { nom: 'Laitue', famille: 'Astéracée', semisDebut: 2, semisFin: 9, plantationDebut: 3, plantationFin: 10, recolteDebut: 4, recolteFin: 11, espacementCm: 25, hauteurCm: 25, solPH: '6-7', besoinsEau: 'moyen' },
    { nom: 'Basilic', famille: 'Lamiacée', semisDebut: 3, semisFin: 5, plantationDebut: 5, plantationFin: 6, recolteDebut: 6, recolteFin: 10, espacementCm: 20, hauteurCm: 40, solPH: '6-7', besoinsEau: 'moyen' },
    { nom: 'Ail rose de Lautrec', famille: 'Alliacée', semisDebut: null, semisFin: null, plantationDebut: 10, plantationFin: 11, recolteDebut: 6, recolteFin: 7, espacementCm: 15, hauteurCm: 60, solPH: '6-7', besoinsEau: 'faible', notes: 'IGP local' },
    { nom: 'Pomme de terre Sarpo Mira', famille: 'Solanacée', semisDebut: null, semisFin: null, plantationDebut: 3, plantationFin: 4, recolteDebut: 7, recolteFin: 9, espacementCm: 35, hauteurCm: 70, solPH: '5.5-6.5', besoinsEau: 'moyen', notes: 'Résistant mildiou' },
    { nom: 'Poireau', famille: 'Alliacée', semisDebut: 2, semisFin: 4, plantationDebut: 5, plantationFin: 7, recolteDebut: 9, recolteFin: 3, espacementCm: 15, hauteurCm: 60, solPH: '6-7.5', besoinsEau: 'moyen' },
    { nom: 'Chou kale', famille: 'Brassicacée', semisDebut: 4, semisFin: 6, plantationDebut: 6, plantationFin: 8, recolteDebut: 9, recolteFin: 3, espacementCm: 50, hauteurCm: 80, solPH: '6-7', besoinsEau: 'moyen' },
  ])

  // Associations
  await db.associations.bulkAdd([
    { plante1: 'Tomate', plante2: 'Basilic', type: 'bonne', raison: 'Le basilic repousse les pucerons et améliore le goût des tomates' },
    { plante1: 'Tomate', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'La carotte allège le sol autour des tomates' },
    { plante1: 'Tomate', plante2: 'Fenouil', type: 'mauvaise', raison: 'Le fenouil inhibe la croissance des tomates' },
    { plante1: 'Haricot vert', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'Association classique, se complètent bien' },
    { plante1: 'Haricot vert', plante2: 'Oignon', type: 'mauvaise', raison: "L'oignon inhibe la croissance des haricots" },
    { plante1: 'Laitue', plante2: 'Carotte Chantenay', type: 'bonne', raison: 'La laitue utilise l\'espace entre les carottes' },
  ])

  await setSetting('seeded', true)
}
