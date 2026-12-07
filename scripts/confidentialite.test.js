import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { construireCsp, directive } from './csp.mjs'
import { verifierBuild, hotesCites, citationsDuDepot, hotesCredits } from './verifier-confidentialite.mjs'

const lire = chemin => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'))
const { destinations } = lire('../src/data/destinations-reseau.json')

describe('liste des destinations réseau', () => {
  it('chaque destination est complète et son statut valide', () => {
    for (const d of destinations) {
      expect(['prevu', 'actif'], d.id).toContain(d.statut)
      expect(['connect-src', 'img-src'], d.id).toContain(d.directive)
      for (const champ of ['id', 'fonction', 'cdc', 'service', 'envoye']) expect(d[champ], `${d.id}.${champ}`).toBeTruthy()
    }
  })
  it('une destination active porte au moins un hôte, en nom exact (pas de joker ni de chemin)', () => {
    for (const d of destinations.filter(d => d.statut === 'actif')) {
      expect(d.hotes.length, d.id).toBeGreaterThan(0)
      for (const h of d.hotes) expect(h, d.id).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/)
    }
  })
  it('une destination active qui exige un crédit le décrit entièrement', () => {
    for (const d of destinations.filter(d => d.credit)) {
      for (const champ of ['texte', 'url', 'licence', 'licenceUrl']) expect(d.credit[champ], `${d.id}.credit.${champ}`).toBeTruthy()
    }
    expect(destinations.find(d => d.id === 'climat-open-meteo').credit.licence).toBe('CC BY 4.0')
  })
  it('chaque destination figure dans docs/reseau.md', () => {
    const doc = readFileSync(new URL('../docs/reseau.md', import.meta.url), 'utf8')
    for (const d of destinations) expect(doc, d.id).toContain(`\`${d.id}\``)
  })
})

describe('construction de la CSP', () => {
  it('sans destination active : aucune connexion externe, aucune image externe', () => {
    const csp = construireCsp(destinations.map(d => ({ ...d, statut: 'prevu' })))
    expect(directive(csp, 'connect-src')).toEqual(["'self'"])
    expect(directive(csp, 'img-src')).toEqual(["'self'", 'data:', 'blob:'])
    expect(directive(csp, 'default-src')).toEqual(["'self'"])
    expect(directive(csp, 'script-src')).toEqual(["'self'"])
    expect(directive(csp, 'object-src')).toEqual(["'none'"])
  })
  it('une destination active ouvre sa directive, et seulement elle', () => {
    const csp = construireCsp([
      { statut: 'actif', directive: 'connect-src', hotes: ['https://api.exemple.test'] },
      { statut: 'prevu', directive: 'connect-src', hotes: ['https://pas-encore.test'] },
      { statut: 'actif', directive: 'img-src', hotes: ['https://tuiles.exemple.test'] },
    ])
    expect(directive(csp, 'connect-src')).toEqual(["'self'", 'https://api.exemple.test'])
    expect(directive(csp, 'img-src')).toContain('https://tuiles.exemple.test')
    expect(csp).not.toContain('pas-encore')
  })
})

describe('contrôle du build', () => {
  let dist
  const cspVide = construireCsp([]).replaceAll("'", '&#39;')
  const html = csp => `<html><head><meta http-equiv="Content-Security-Policy" content="${csp}"></head></html>`
  const ecrire = (nom, contenu) => writeFileSync(join(dist, nom), contenu)
  const controle = (paquets = ['react', 'dexie'], dest = destinations) => verifierBuild({ dist, destinations: dest, paquets })

  beforeEach(() => {
    dist = mkdtempSync(join(tmpdir(), 'build-'))
    ecrire('index.html', html(cspVide))
    ecrire('app.js', 'console.log("bonjour")')
    ecrire('style.css', 'body{color:red}')
  })
  afterEach(() => rmSync(dist, { recursive: true, force: true }))

  it('accepte un build propre', () => expect(controle()).toEqual([]))
  it('refuse un build sans CSP', () => {
    ecrire('index.html', '<html></html>')
    expect(controle().join()).toMatch(/CSP\) absente/)
  })
  it('refuse une police ou une feuille de style externe', () => {
    ecrire('style.css', "@import url('https://fonts.googleapis.com/css2?family=Inter');")
    expect(controle().join()).toMatch(/fonts\.googleapis\.com/)
  })
  it('refuse une adresse externe non déclarée dans le JavaScript', () => {
    ecrire('app.js', 'fetch("https://collecte.exemple.test/x")')
    expect(controle().join()).toMatch(/collecte\.exemple\.test/)
  })
  it('n’entend pas l’hôte d’une destination active inscrit dans la CSP comme une ressource du HTML', () => {
    const dest = [{ statut: 'actif', directive: 'connect-src', hotes: ['https://api.exemple.test'] }]
    ecrire('index.html', html(construireCsp(dest).replaceAll("'", '&#39;')))
    expect(controle(undefined, dest)).toEqual([])
    ecrire('index.html', html(construireCsp(dest).replaceAll("'", '&#39;')).replace('</head>', '<link rel="stylesheet" href="https://api.exemple.test/s.css"></head>'))
    expect(controle(undefined, dest).join()).toMatch(/ressource externe : api\.exemple\.test/)
  })
  it('accepte une adresse déclarée par une destination', () => {
    ecrire('app.js', 'fetch("https://api.exemple.test/x")')
    const dest = [{ statut: 'actif', directive: 'connect-src', hotes: ['https://api.exemple.test'] }]
    expect(controle(undefined, dest).join()).not.toMatch(/api\.exemple\.test/)
  })
  it('accepte dans le JavaScript un lien de citation de sources.json, jamais dans le HTML ou le CSS', () => {
    const citations = hotesCites({ sources: [{ id: 's', url: 'https://extension.exemple.edu/fiche' }] })
    expect(citations).toEqual(['extension.exemple.edu'])
    ecrire('app.js', 'const lien="https://extension.exemple.edu/fiche"')
    expect(verifierBuild({ dist, destinations, paquets: [], citations })).toEqual([])
    ecrire('style.css', "body{background:url('https://extension.exemple.edu/i.png')}")
    expect(verifierBuild({ dist, destinations, paquets: [], citations }).join()).toMatch(/ressource externe : extension\.exemple\.edu/)
  })
  it('accepte dans le JavaScript les liens de crédit et de documentation d’une destination', () => {
    const dest = [{ statut: 'actif', directive: 'connect-src', hotes: ['https://api.exemple.test'], documentation: 'https://doc.exemple.test/api', credit: { url: 'https://exemple.test/', licenceUrl: 'https://licences.exemple.org/by' } }]
    expect(hotesCredits({ destinations: dest })).toEqual(['doc.exemple.test', 'exemple.test', 'licences.exemple.org'])
    ecrire('app.js', 'const a="https://exemple.test/",b="https://licences.exemple.org/by"')
    expect(verifierBuild({ dist, destinations: dest, paquets: [], citations: hotesCredits({ destinations: dest }) })).toEqual([])
  })
  it('refuse un script de mesure d’audience', () => {
    ecrire('app.js', 'var s=document.createElement("script");s.src="x";gtag("config","G-1")')
    expect(controle().join()).toMatch(/gtag\(/)
    ecrire('app.js', 'navigator.sendBeacon("/m")')
    expect(controle().join()).toMatch(/sendBeacon/)
  })
  it('refuse une CSP qui ouvre un hôte non déclaré', () => {
    ecrire('index.html', html(construireCsp([{ statut: 'actif', directive: 'connect-src', hotes: ['https://intrus.test'] }]).replaceAll("'", '&#39;')))
    expect(controle().join()).toMatch(/intrus\.test/)
  })
  it('refuse une CSP qui autorise eval ou les scripts en ligne', () => {
    ecrire('index.html', html(cspVide.replace('script-src &#39;self&#39;', 'script-src &#39;self&#39; &#39;unsafe-inline&#39;')))
    expect(controle().join()).toMatch(/trop permissif/)
  })
  it('refuse une dépendance de mesure d’audience', () => {
    expect(controle(['react', '@sentry/browser', 'posthog-js']).join()).toMatch(/@sentry\/browser[\s\S]*posthog-js/)
  })
})

describe('le vrai build (si présent)', () => {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  it.skipIf(!existsSync(join(dist, 'index.html')))('est conforme', () => {
    const verrou = lire('../package-lock.json')
    const paquets = Object.keys(verrou.packages).filter(Boolean).map(c => c.replace(/^.*node_modules\//, ''))
    expect(verifierBuild({ dist, destinations, paquets, citations: citationsDuDepot(fileURLToPath(new URL('..', import.meta.url))) })).toEqual([])
  })
})
