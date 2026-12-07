// Licences des dépendances livrées avec l'application (CDC §5 Licences, #39). La liste est
// tirée au build du verrou npm, des modules du service worker et des polices embarquées ;
// la CI échoue si l'une d'elles est incompatible avec l'AGPL-3.0.
// Lancé seul : `npm run verifier:licences`, après `npm run build`.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Licences compatibles avec l'AGPL-3.0 d'après la liste de la FSF
// (gnu.org/licenses/license-list). Une licence absente d'ici fait échouer : à vérifier
// avant de l'ajouter. OFL-1.1 : polices distribuées à côté du programme.
export const COMPATIBLES = [
  'MIT', 'MIT-0', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'Zlib',
  'CC0-1.0', 'Unlicense', 'MPL-2.0', 'OFL-1.1',
  'LGPL-3.0-only', 'LGPL-3.0-or-later', 'GPL-3.0-only', 'GPL-3.0-or-later',
  'AGPL-3.0-only', 'AGPL-3.0-or-later',
]

// Modules que le générateur du service worker copie dans le build (outils de développement
// pour npm, mais livrés). Le contrôle du build vérifie que la liste est complète.
const WORKBOX = ['workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies']

// Fichiers livrés qui ne viennent pas de npm
const AUTRES = [
  { nom: 'Inter', version: '', licence: 'OFL-1.1', fichier: 'src/assets/fonts/LICENSE-Inter-OFL.txt' },
]

/** Une expression SPDX est compatible si l'une de ses alternatives l'est entièrement. */
export function compatible(expression) {
  if (typeof expression !== 'string' || !expression.trim()) return false
  return expression.replace(/[()]/g, '').split(/\s+OR\s+/)
    .some(alternative => alternative.split(/\s+AND\s+/).every(l => COMPATIBLES.includes(l.trim())))
}

const lire = chemin => readFileSync(chemin, 'utf8')

function paquet(racine, dossier) {
  const base = join(racine, dossier)
  const { name, version, license } = JSON.parse(lire(join(base, 'package.json')))
  const texte = readdirSync(base).filter(f => /^(licen[cs]e|copying|notice)/i.test(f)).sort()
    .map(f => lire(join(base, f)).trim()).join('\n\n')
  return { nom: name, version, licence: license, texte }
}

export function licencesLivrees(racine) {
  const verrou = JSON.parse(lire(join(racine, 'package-lock.json'))).packages
  const production = Object.entries(verrou)
    .filter(([chemin, p]) => chemin && !p.dev && !p.devOptional && existsSync(join(racine, chemin)))
    .map(([chemin]) => chemin)
  const dossiers = [...production, ...WORKBOX.map(n => `node_modules/${n}`)]
  return [
    ...dossiers.map(d => paquet(racine, d)),
    ...AUTRES.map(({ fichier, ...a }) => ({ ...a, texte: lire(join(racine, fichier)).trim() })),
  ].sort((a, b) => a.nom.localeCompare(b.nom))
}

/** Modules Workbox réellement présents dans le service worker construit. */
export const modulesWorkbox = texte =>
  [...new Set([...texte.matchAll(/workbox:([a-z-]+):\d/g)].map(m => `workbox-${m[1]}`))]

/** Erreurs d'une liste de dépendances livrées (et du service worker, si fourni). */
export function controler(liste, serviceWorker = '') {
  const erreurs = []
  for (const { nom, licence, texte } of liste) {
    if (!compatible(licence)) erreurs.push(`${nom} : licence « ${licence ?? 'absente'} » non reconnue compatible avec l'AGPL-3.0`)
    if (!texte) erreurs.push(`${nom} : texte de licence introuvable`)
  }
  const noms = new Set(liste.map(l => l.nom))
  for (const m of modulesWorkbox(serviceWorker)) {
    if (!noms.has(m)) erreurs.push(`${m} : livré dans le service worker mais absent de la liste (scripts/licences.mjs)`)
  }
  return erreurs
}

function lancer() {
  const racine = fileURLToPath(new URL('..', import.meta.url))
  const dist = join(racine, 'dist')
  const serviceWorker = readdirSync(dist).filter(f => /^(sw|workbox-.*)\.js$/.test(f)).map(f => lire(join(dist, f))).join('\n')
  const liste = licencesLivrees(racine)
  const erreurs = controler(liste, serviceWorker)
  if (erreurs.length) {
    console.error('Licences : le build n\'est pas distribuable.\n- ' + erreurs.join('\n- '))
    process.exit(1)
  }
  console.log(`Licences : ${liste.length} dépendances livrées, toutes compatibles avec l'AGPL-3.0.`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) lancer()
