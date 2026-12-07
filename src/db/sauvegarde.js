// Sauvegarde : export de toutes les données en un fichier JSON versionné, et import
// (remplacer ou fusionner). CDC F0.1, D1, §5 « Évolution des données ».
//
// Format du fichier (contrat, validé le 2026-12-06) :
//   { application: 'potager-manager', format: 1, schema: <version Dexie>,
//     exporteLe: <date ISO>, tables: { <table>: [lignes brutes avec leur id] } }
// `format` décrit l'enveloppe ; `schema` est la version de la base (SCHEMAS de database.js).
import Dexie from 'dexie'
import { db as dbApp, SCHEMAS, declarerSchema } from './database.js'

export const APPLICATION = 'potager-manager'
export const FORMAT = 1

/** Toutes les tables de la base, dans un objet prêt à sérialiser en JSON. */
export async function exporterDonnees(base = dbApp) {
  await base.open()
  const tables = {}
  for (const t of base.tables) tables[t.name] = await t.toArray()
  return {
    application: APPLICATION,
    format: FORMAT,
    schema: base.verno,
    exporteLe: new Date().toISOString(),
    tables,
  }
}

/** Erreur d'import, au message lisible par le jardinier. */
export class ErreurSauvegarde extends Error {
  constructor(message) {
    super(message)
    this.name = 'ErreurSauvegarde'
  }
}

const estObjet = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const estEntierPositif = v => Number.isInteger(v) && v > 0

/** Lit le texte d'un fichier choisi par l'utilisateur. */
export function lireFichierSauvegarde(texte) {
  try {
    return JSON.parse(texte)
  } catch {
    throw new ErreurSauvegarde("Ce fichier n'est pas un fichier JSON lisible.")
  }
}

/** Noms des tables qui existent à une version de schéma donnée. */
export function tablesDuSchema(version, schemas = SCHEMAS) {
  const tables = new Set()
  for (const s of schemas) {
    if (s.version > version) break
    for (const [nom, def] of Object.entries(s.stores)) {
      if (def === null) tables.delete(nom)
      else tables.add(nom)
    }
  }
  return tables
}

/** Vérifie la structure d'un fichier ; lève une ErreurSauvegarde sinon. */
export function validerSauvegarde(fichier, schemas = SCHEMAS) {
  if (!estObjet(fichier) || fichier.application !== APPLICATION) {
    throw new ErreurSauvegarde("Ce fichier n'est pas une sauvegarde de Potager Manager.")
  }
  const versionSchema = schemas.at(-1).version
  if (!estEntierPositif(fichier.format)) throw new ErreurSauvegarde('Sauvegarde abîmée : numéro de format invalide.')
  if (!estEntierPositif(fichier.schema)) throw new ErreurSauvegarde('Sauvegarde abîmée : numéro de schéma invalide.')
  if (fichier.format > FORMAT || fichier.schema > versionSchema) {
    throw new ErreurSauvegarde(
      'Cette sauvegarde a été créée par une version plus récente de Potager Manager. '
      + "Mettez l'application à jour pour l'importer.",
    )
  }
  if (!estObjet(fichier.tables)) throw new ErreurSauvegarde('Sauvegarde abîmée : liste des tables absente.')
  const connues = tablesDuSchema(fichier.schema, schemas)
  for (const [nom, lignes] of Object.entries(fichier.tables)) {
    if (!connues.has(nom)) throw new ErreurSauvegarde(`Sauvegarde abîmée : table inconnue « ${nom} ».`)
    if (!Array.isArray(lignes)) throw new ErreurSauvegarde(`Sauvegarde abîmée : table « ${nom} » mal formée.`)
    const ids = new Set()
    lignes.forEach((ligne, i) => {
      if (!estObjet(ligne)) throw new ErreurSauvegarde(`Sauvegarde abîmée : table « ${nom} » : ligne ${i + 1} mal formée.`)
      if (!estEntierPositif(ligne.id)) {
        throw new ErreurSauvegarde(`Sauvegarde abîmée : table « ${nom} » : ligne ${i + 1} sans identifiant valide.`)
      }
      if (ids.has(ligne.id)) throw new ErreurSauvegarde(`Sauvegarde abîmée : table « ${nom} » : identifiant ${ligne.id} en double.`)
      ids.add(ligne.id)
    })
  }
}

/**
 * Amène les tables d'un fichier validé à la dernière version de schéma. Le fichier est
 * chargé dans une base temporaire ouverte à sa version, puis cette base est rouverte à la
 * dernière version : ce sont les migrations Dexie de SCHEMAS qui transforment les données.
 */
export async function migrerSauvegarde(fichier, schemas = SCHEMAS) {
  const derniere = schemas.at(-1).version
  if (fichier.schema === derniere) return fichier.tables
  const nom = `PotagerManagerImport-${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    const ancienne = declarerSchema(new Dexie(nom), schemas, fichier.schema)
    await ancienne.open()
    await ancienne.transaction('rw', ancienne.tables, async () => {
      for (const t of ancienne.tables) {
        const lignes = fichier.tables[t.name] ?? []
        if (lignes.length) await t.bulkPut(lignes)
      }
    })
    ancienne.close()
    const migree = declarerSchema(new Dexie(nom), schemas)
    await migree.open()
    const tables = {}
    for (const t of migree.tables) tables[t.name] = await t.toArray()
    migree.close()
    return tables
  } finally {
    await Dexie.delete(nom)
  }
}

// ─── fusion ──────────────────────────────────────────────────────────────────
// Fusionner = ajouter le contenu du fichier à la base. Une règle par table, dans l'ordre
// des dépendances (une table référencée passe avant celles qui la référencent) :
//   ajout     : nouvelle ligne, nouvel identifiant (objets du jardin) ;
//   catalogue : ligne ignorée si sa clé existe déjà, sinon ajoutée (plantes : la `cle`
//               de la fiche du catalogue, ou le nom pour une plante du jardinier) ;
//   unique    : ligne ignorée si sa clé existe déjà (réglages) ;
//   singleton : ligne ignorée si la table a déjà une ligne (poulailler).
// `refs` : champ → table référencée ; l'identifiant est traduit, ou mis à null s'il ne
// correspond à aucune ligne (dans une liste d'identifiants, il est retiré).
// `refsTypees` : couples [champ id, champ type] (table `connexions`) ; une ligne dont
// une référence ne se traduit pas est écartée.
// `requis` : références sans lesquelles la ligne n'a pas de sens ; elle est alors écartée.
// Toute nouvelle table du schéma doit recevoir sa règle ici (un test le vérifie).
const cleAssociation = a => (a.cle ? `cle:${a.cle}` : [
  [String(a.plantes1Ids ?? a.plante1Id ?? a.plante1), String(a.plantes2Ids ?? a.plante2Id ?? a.plante2)].sort().join('|'),
  a.type,
].join('|'))

export const REGLES_FUSION = {
  settings:         { type: 'unique', cle: s => s.key },
  niveaux:          { type: 'ajout' },
  planches:         { type: 'ajout', refs: { niveauId: 'niveaux' } },
  arbres:           { type: 'ajout', refs: { niveauId: 'niveaux' } },
  cuves:            { type: 'ajout', refs: { niveauId: 'niveaux' } },
  poulailler:       { type: 'singleton' },
  secteurs:         { type: 'ajout' },
  sol:              { type: 'ajout' },
  climat:           { type: 'ajout' },
  materielArrosage: { type: 'ajout', refs: { plancheIds: 'planches' } },
  planRotation:     { type: 'ajout', refs: { plancheId: 'planches' }, requis: ['plancheId'] },
  plantes:          { type: 'catalogue', cle: p => (p.cle ? `cle:${p.cle}` : `nom:${p.nom}`) },
  races:            { type: 'catalogue', cle: r => r.nom },
  associations:     { type: 'catalogue', cle: cleAssociation, refs: { plantes1Ids: 'plantes', plantes2Ids: 'plantes', planteIds: 'plantes' } },
  ravageurs:        { type: 'catalogue', cle: r => r.cle, refs: { planteIds: 'plantes' } },
  cultures:         { type: 'ajout', refs: { plancheId: 'planches', planteId: 'plantes' }, requis: ['plancheId', 'planteId'] },
  journal:          { type: 'ajout', refs: { plancheId: 'planches', planteId: 'plantes' } },
  semences:         { type: 'ajout', refs: { planteId: 'plantes' }, requis: ['planteId'] },
  connexions:       { type: 'ajout', refsTypees: [['sourceId', 'sourceType'], ['cibleId', 'cibleType']] },
}

/** Table désignée par un type d'objet dans `connexions`. */
const TABLE_DU_TYPE = { niveau: 'niveaux', planche: 'planches', arbre: 'arbres', cuve: 'cuves', poulailler: 'poulailler' }

async function fusionner(base, donnees) {
  const correspondances = {} // table → Map(id du fichier → id dans la base)
  const ajoutes = {}
  const ignores = {}
  const nomsBase = new Set(base.tables.map(t => t.name))

  for (const nom of Object.keys(donnees)) {
    if ((donnees[nom]?.length ?? 0) > 0 && !REGLES_FUSION[nom]) {
      throw new Error(`Table « ${nom} » sans règle de fusion (src/db/sauvegarde.js).`)
    }
  }

  for (const [nom, regle] of Object.entries(REGLES_FUSION)) {
    if (!nomsBase.has(nom)) continue
    const table = base.table(nom)
    const corr = correspondances[nom] = new Map()
    ajoutes[nom] = 0
    ignores[nom] = 0
    const locales = await table.toArray()
    const parCle = regle.cle ? new Map(locales.map(l => [regle.cle(l), l.id])) : null

    for (const { id, ...ligne } of donnees[nom] ?? []) {
      for (const [champ, cible] of Object.entries(regle.refs ?? {})) {
        const traduire = v => correspondances[cible]?.get(v) ?? null
        if (ligne[champ] === undefined || ligne[champ] === null) continue
        if (Array.isArray(ligne[champ])) ligne[champ] = ligne[champ].map(traduire).filter(v => v !== null)
        else ligne[champ] = traduire(ligne[champ])
      }
      let ecartee = (regle.requis ?? []).some(champ => ligne[champ] === null || ligne[champ] === undefined)
      for (const [champId, champType] of regle.refsTypees ?? []) {
        const nouvel = correspondances[TABLE_DU_TYPE[ligne[champType]]]?.get(ligne[champId])
        if (nouvel === undefined) ecartee = true
        else ligne[champId] = nouvel
      }
      if (ecartee) { ignores[nom]++; continue }

      const existante = regle.type === 'singleton' ? locales[0]?.id : parCle?.get(regle.cle(ligne))
      if ((regle.type === 'catalogue' || regle.type === 'unique' || regle.type === 'singleton') && existante !== undefined) {
        corr.set(id, existante)
        ignores[nom]++
        continue
      }
      const nouvelId = await table.add(ligne)
      corr.set(id, nouvelId)
      if (parCle) parCle.set(regle.cle(ligne), nouvelId)
      if (regle.type === 'singleton') locales.push({ ...ligne, id: nouvelId })
      ajoutes[nom]++
    }
  }
  return { ajoutes, ignores }
}

async function remplacer(base, donnees) {
  const ajoutes = {}
  for (const t of base.tables) {
    await t.clear()
    const lignes = donnees[t.name] ?? []
    if (lignes.length) await t.bulkPut(lignes)
    ajoutes[t.name] = lignes.length
  }
  return { ajoutes, ignores: {} }
}

const MODES = ['remplacer', 'fusionner']

/**
 * Importe un fichier de sauvegarde (objet déjà lu) en mode 'remplacer' ou 'fusionner'.
 * Tout se fait dans une seule transaction : en cas d'erreur, la base reste intacte.
 * Renvoie le bilan { ajoutes: {table: n}, ignores: {table: n} }.
 */
export async function importerDonnees(fichier, mode, base = dbApp, schemas = SCHEMAS) {
  if (!MODES.includes(mode)) throw new ErreurSauvegarde(`Mode d'import inconnu : ${mode}.`)
  validerSauvegarde(fichier, schemas)
  const donnees = await migrerSauvegarde(fichier, schemas)
  await base.open()
  return base.transaction('rw', base.tables, () =>
    mode === 'remplacer' ? remplacer(base, donnees) : fusionner(base, donnees))
}

// ─── présentation ────────────────────────────────────────────────────────────
const deux = n => String(n).padStart(2, '0')

/** Nom proposé au téléchargement, daté du jour (heure locale). */
export function nomFichierSauvegarde(date = new Date()) {
  return `potager-manager-sauvegarde-${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}.json`
}

const LIBELLES = [
  ['niveaux', 'niveau', 'niveaux'],
  ['planches', 'planche', 'planches'],
  ['cuves', 'cuve', 'cuves'],
  ['arbres', 'arbre', 'arbres'],
  ['secteurs', 'secteur', 'secteurs'],
  ['sol', 'diagnostic du sol', 'diagnostics du sol'],
  ['poulailler', 'poulailler', 'poulaillers'],
  ['materielArrosage', "matériel d'arrosage", "matériels d'arrosage"],
  ['plantes', 'plante', 'plantes'],
  ['races', 'race de poule', 'races de poules'],
  ['associations', 'association', 'associations'],
  ['cultures', 'culture', 'cultures'],
  ['journal', 'entrée de journal', 'entrées de journal'],
  ['semences', 'lot de semences', 'lots de semences'],
]

/** Résumé lisible du contenu d'un fichier (« 2 niveaux, 5 planches… »). */
export function resumeSauvegarde(fichier) {
  const parties = LIBELLES
    .map(([table, un, plusieurs]) => [fichier.tables?.[table]?.length ?? 0, un, plusieurs])
    .filter(([n]) => n > 0)
    .map(([n, un, plusieurs]) => `${n} ${n > 1 ? plusieurs : un}`)
  return parties.length ? parties.join(', ') : 'aucune donnée de jardin'
}
