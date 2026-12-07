import Dexie from 'dexie'
import { migrerPlanteV2 } from '../catalogue/catalogue.js'
import { upgradeV3 } from '../catalogue/associations.js'

// ─── schéma ──────────────────────────────────────────────────────────────────
// Une entrée par version, jamais réécrite : un changement de schéma ajoute une version
// (avec sa fonction `upgrade` si les données doivent être transformées). La même liste
// sert à la base de l'application et à la migration des fichiers de sauvegarde anciens
// (src/db/sauvegarde.js) : une migration ne s'écrit qu'une fois.
// Toute nouvelle table doit aussi recevoir sa règle de fusion dans sauvegarde.js.
const TYPES_V10 = { 'Goutte-à-goutte': 'goutte-a-goutte', 'Tuyau poreux': 'tuyau-poreux', Filtre: 'filtre' }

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
  {
    // Catalogue de plantes sourcé (F1.2, #9) : chaque plante porte `cle` (fiche du
    // catalogue) et `origine` ('catalogue' | 'jardinier'). Les anciennes plantes de
    // départ qui ont une fiche sourcée sont remplacées sur place (même identifiant) ;
    // les autres sont gardées comme plantes du jardinier. `famille` n'est plus indexée
    // (c'est désormais une valeur sourcée, un objet).
    version: 2,
    stores: { plantes: '++id, cle, nom, origine' },
    upgrade: tx => tx.table('plantes').toCollection().modify((p, ref) => { ref.value = migrerPlanteV2(p) }),
  },
  {
    // Associations sourcées (F1.4, #10) : plantes par identifiant (`plantes1Ids`,
    // `plantes2Ids`, et `planteIds` qui les réunit, indexé), `cle` de l'entrée livrée,
    // `origine`, relation, mécanisme, niveau de preuve et source. Les 6 associations de
    // départ restées intactes sont supprimées (le jeu sourcé les remplace) ; les autres
    // sont gardées comme associations du jardinier.
    version: 3,
    stores: { associations: '++id, cle, *planteIds, origine' },
    upgrade: upgradeV3,
  },
  {
    // Cultures par planche (F1.1, #12) : nouvelle table, aucune donnée à transformer.
    version: 4,
    stores: { cultures: '++id, plancheId, planteId, saison' },
  },
  {
    // Journal daté par planche (F1.10, #14) : nouvelle table, aucune donnée à transformer.
    version: 5,
    stores: { journal: '++id, plancheId, planteId, date' },
  },
  {
    // Type de planche (F1.8, #18) : `planches` gagne `type` et `profondeurCm` (bac),
    // non indexés et facultatifs : une planche sans eux est « type non précisé ».
    version: 6,
    stores: {},
  },
  {
    // Zones et secteurs (F2.6, #22) : nouvelle table des secteurs observés ; les éléments
    // du plan gagnent `zone` (0 à 5), non indexée et facultative.
    version: 7,
    stores: { secteurs: '++id, type' },
  },
  {
    // Grainothèque (F2.7, #35) : nouvelle table, aucune donnée à transformer.
    version: 8,
    stores: { semences: '++id, planteId, annee' },
  },
  {
    // Ravageurs, maladies et auxiliaires (F1.9, #19) : nouvelle table, remplie au
    // démarrage depuis les fiches livrées (src/data/ravageurs.json).
    version: 9,
    stores: { ravageurs: '++id, cle, categorie, *planteIds' },
  },
  {
    // Matériel d'arrosage (F1.11, #20) : `materielArrosage` gagne `plancheIds` (indexé),
    // `pressionMinBar`, `pressionMaxBar` et `source` ; `type` devient la clé d'un type du
    // catalogue (src/data/materiel.json). Un ancien libellé sans équivalent sûr
    // (« Programmateur », « Aspersion »…) est gardé : le jardinier le précisera.
    version: 10,
    stores: { materielArrosage: '++id, type, actif, *plancheIds' },
    upgrade: tx => tx.table('materielArrosage').toCollection().modify(m => {
      if (Object.hasOwn(TYPES_V10, m.type)) m.type = TYPES_V10[m.type]
    }),
  },
  {
    // Besoin en eau et autonomie (F1.5, #21) : `cultures` gagne `stade`, `cuves` gagne
    // `surfaceToitureM2`, non indexés et facultatifs.
    version: 11,
    stores: {},
  },
  {
    // Plan de rotation pluriannuel (F1.6, #17) : une ligne par planche, `anneeDebut`,
    // `cycle` (3 ou 4), `groupeDepart` (clé d'un groupe du plan, src/rotation.js) et
    // `intercultures` ({ année: clé d'engrais vert, src/data/engrais-verts.json }).
    version: 12,
    stores: { planRotation: '++id, plancheId' },
  },
  {
    // Diagnostic du sol (F1.12, #23) : nouvelle table, une ligne par diagnostic daté,
    // `zone` (0 à 5, null = terrain entier) et les relevés bruts des tests (src/sol.js).
    version: 13,
    stores: { sol: '++id, date' },
  },
  {
    // Climat du terrain (F2.5, #26) : nouvelle table, une ligne par analyse (source,
    // coordonnées arrondies, période, date du calcul, indicateurs ; jamais les données
    // brutes). Aucune donnée à transformer.
    version: 14,
    stores: { climat: '++id, source, calculeLe' },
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

  // Les plantes viennent du catalogue sourcé (src/data/plantes.json), chargé par
  // synchroniserCatalogue (src/catalogue/catalogue.js) à chaque démarrage.

  // Les associations viennent du jeu sourcé (src/data/associations.json), chargé par
  // synchroniserAssociations (src/catalogue/associations.js) à chaque démarrage.

  await setSetting('seeded', true)
}
