// Contrôle de confidentialité du build (CDC §5, ticket #38). À lancer après `npm run build`
// (la CI le fait) : échoue si le build contient un traqueur, une mesure d'audience, une
// ressource externe non déclarée, ou une CSP qui ne colle pas à la liste des destinations.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { directive, hotesActifs } from './csp.mjs'
import { informationsLicences } from './module-licences.mjs'

// Noms de services de mesure d'audience, de suivi ou de rapport d'erreurs. Un nom de
// paquet ou une chaîne de ce genre dans le build, ou dans package-lock.json, fait échouer.
export const TRAQUEURS = [
  'google-analytics', 'googletagmanager', 'gtag(', 'doubleclick.net', 'plausible', 'matomo',
  'piwik', 'hotjar', 'mixpanel', 'segment.com', 'analytics.js', 'posthog', 'umami',
  'fathom', 'clarity.ms', 'amplitude', 'heap-analytics', 'fullstory', 'logrocket',
  'sentry', 'bugsnag', 'datadog', 'newrelic', 'facebook.net', 'connect.facebook',
  'static.cloudflareinsights', 'vercel-insights', 'va.vercel-scripts', 'statcounter',
  'simpleanalytics', 'goatcounter', 'counter.dev', 'sendBeacon',
]

// Adresses présentes dans le build mais jamais appelées : espaces de noms XML et liens
// dans des messages d'erreur de bibliothèques. Toute autre adresse fait échouer.
export const ADRESSES_INERTES = [
  'www.w3.org', // espaces de noms SVG / XML
  'react.dev', // lien dans les messages d'erreur de React
  'leafletjs.com', // lien du bandeau d'attribution de Leaflet, désactivé (attributionControl: false) : jamais affiché ni chargé
  'bit.ly', 'tinyurl.com', // liens dans les messages d'erreur de Workbox et de Dexie
]

// Noms de paquets npm de mesure d'audience, de suivi ou de rapport d'erreurs.
export const PAQUETS_INTERDITS = /^(@sentry\/|sentry|@datadog\/|posthog|mixpanel|@segment\/|analytics$|react-ga|react-gtag|@vercel\/analytics|@vercel\/speed-insights|plausible|matomo|@amplitude\/|amplitude|hotjar|@hotjar\/|logrocket|fullstory|@fullstory\/|bugsnag|@bugsnag\/|newrelic|@newrelic\/|web-vitals$|universal-analytics|@microsoft\/clarity|fathom|umami|goatcounter|heap-)/i
// Paquet connu comme inoffensif : sous-paquet de Workbox, installé par workbox-build pour
// la génération du service worker mais absent du build (le contrôle du JavaScript le prouve).
export const PAQUETS_AUTORISES = ['workbox-google-analytics']

function fichiers(dossier) {
  return readdirSync(dossier).flatMap(nom => {
    const chemin = join(dossier, nom)
    return statSync(chemin).isDirectory() ? fichiers(chemin) : [chemin]
  })
}

export function adressesExternes(texte) {
  return [...new Set([...texte.matchAll(/https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi)].map(m => m[1].toLowerCase()))]
}

// Liens de citation : les adresses des sources de jardinage (src/data/sources.json) sont
// affichées comme liens que le jardinier peut ouvrir lui-même ; l'application ne les
// appelle jamais (le test « zéro requête » le vérifie). Admises dans le JavaScript
// seulement, jamais comme ressource du HTML ou du CSS.
export function hotesCites({ sources }) {
  return [...new Set(sources.filter(s => s.url).map(s => new URL(s.url).hostname.toLowerCase()))]
}

// Même règle pour le crédit qu'exige une source de données en ligne (lien vers le service
// et vers sa licence, affichés près des résultats) et pour sa documentation.
export function hotesCredits({ destinations }) {
  const urls = destinations.flatMap(d => [d.documentation, d.credit?.url, d.credit?.licenceUrl]).filter(Boolean)
  return [...new Set(urls.map(u => new URL(u).hostname.toLowerCase()))]
}

// Même règle pour les adresses que citent les textes de licence et le lien vers le dépôt
// (écran « À propos ») : du texte affiché, jamais appelé.
export function citationsDuDepot(racine) {
  const lire = chemin => JSON.parse(readFileSync(join(racine, chemin), 'utf8'))
  return [...new Set([
    ...hotesCites(lire('src/data/sources.json')),
    ...hotesCredits(lire('src/data/destinations-reseau.json')),
    ...adressesExternes(JSON.stringify(informationsLicences(racine))),
  ])]
}

export function verifierBuild({ dist, destinations, paquets, citations = [] }) {
  const erreurs = []
  const fichiersBuild = fichiers(dist)
  const texte = f => readFileSync(f, 'utf8')
  const parType = ext => fichiersBuild.filter(f => ext.includes(extname(f)))

  // 1. CSP présente, et exactement celle que la liste des destinations autorise
  const html = texte(join(dist, 'index.html'))
  const meta = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)
  if (!meta) erreurs.push("index.html : politique de sécurité du contenu (CSP) absente")
  else {
    const csp = meta[1].replaceAll('&#39;', "'")
    const attendu = { 'connect-src': hotesActifs(destinations, 'connect-src'), 'img-src': hotesActifs(destinations, 'img-src') }
    for (const [nom, hotes] of Object.entries(attendu)) {
      const externes = (directive(csp, nom) ?? []).filter(s => !/^('.*'|data:|blob:)$/.test(s))
      const inattendus = externes.filter(h => !hotes.includes(h))
      if (inattendus.length) erreurs.push(`CSP ${nom} : hôte non déclaré dans destinations-reseau.json : ${inattendus.join(', ')}`)
    }
    if (/'unsafe-eval'/.test(csp) || /script-src[^;]*'unsafe-inline'/.test(csp)) erreurs.push('CSP : script-src trop permissif')
    if (!/default-src 'self'/.test(csp)) erreurs.push("CSP : default-src 'self' manquant")
  }

  // 2. Aucune ressource externe dans le HTML et le CSS (polices, feuilles de style, images).
  // La CSP elle-même, contrôlée au point 1, cite les hôtes autorisés : elle est mise à part.
  const sansCsp = brut => brut.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/g, '')
  for (const f of parType(['.html', '.css'])) {
    const hotes = adressesExternes(sansCsp(texte(f))).filter(h => !ADRESSES_INERTES.includes(h))
    if (hotes.length) erreurs.push(`${f} : ressource externe : ${hotes.join(', ')}`)
  }

  // 3. Dans le JavaScript : aucune adresse hors liste, aucun nom de traqueur
  const declarees = destinations.flatMap(d => d.hotes).map(h => new URL(h).hostname)
  for (const f of parType(['.js', '.html', '.css', '.webmanifest'])) {
    const brut = sansCsp(texte(f))
    const admises = extname(f) === '.js' ? citations : []
    const hotes = adressesExternes(brut).filter(h => !ADRESSES_INERTES.includes(h) && !declarees.includes(h) && !admises.includes(h))
    if (hotes.length) erreurs.push(`${f} : adresse externe non déclarée : ${hotes.join(', ')}`)
    const bas = brut.toLowerCase()
    for (const t of TRAQUEURS) if (bas.includes(t.toLowerCase())) erreurs.push(`${f} : trace de mesure d'audience ou de suivi : « ${t} »`)
  }

  // 4. Aucune dépendance de mesure d'audience ou de suivi
  for (const p of paquets) {
    if (PAQUETS_INTERDITS.test(p) && !PAQUETS_AUTORISES.includes(p)) erreurs.push(`dépendance interdite : ${p}`)
  }
  return erreurs
}

function lancer() {
  const racine = fileURLToPath(new URL('..', import.meta.url))
  const { destinations } = JSON.parse(readFileSync(join(racine, 'src/data/destinations-reseau.json'), 'utf8'))
  const verrou = JSON.parse(readFileSync(join(racine, 'package-lock.json'), 'utf8'))
  const paquets = Object.keys(verrou.packages ?? {}).filter(Boolean).map(c => c.replace(/^.*node_modules\//, ''))
  const citations = citationsDuDepot(racine)
  const erreurs = verifierBuild({ dist: join(racine, 'dist'), destinations, paquets, citations })
  if (erreurs.length) {
    console.error('Confidentialité : le build n\'est pas conforme.\n- ' + erreurs.join('\n- '))
    process.exit(1)
  }
  console.log(`Confidentialité : build conforme (aucune ressource externe, ${paquets.length} paquets contrôlés).`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) lancer()
