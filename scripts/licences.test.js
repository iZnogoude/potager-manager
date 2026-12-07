// Licences des dépendances livrées et compatibilité avec l'AGPL-3.0 (#39).
import { describe, it, expect } from 'vitest'
import { fileURLToPath } from 'node:url'
import { compatible, controler, licencesLivrees, modulesWorkbox } from './licences.mjs'

const racine = fileURLToPath(new URL('..', import.meta.url))

describe('compatibilité avec l’AGPL-3.0', () => {
  it('accepte les licences permissives et la famille GPL v3', () => {
    for (const l of ['MIT', 'ISC', 'Apache-2.0', 'BSD-3-Clause', 'OFL-1.1', 'GPL-3.0-or-later']) expect(compatible(l), l).toBe(true)
  })
  it('refuse une licence incompatible, inconnue ou absente', () => {
    for (const l of ['GPL-2.0-only', 'SSPL-1.0', 'CC-BY-NC-4.0', 'UNLICENSED', 'SEE LICENSE IN x', '', undefined]) {
      expect(compatible(l), String(l)).toBe(false)
    }
  })
  it('lit les expressions SPDX', () => {
    expect(compatible('(MIT OR GPL-2.0-only)')).toBe(true)
    expect(compatible('MIT AND SSPL-1.0')).toBe(false)
  })
})

describe('liste des dépendances livrées', () => {
  const liste = licencesLivrees(racine)
  const noms = liste.map(l => l.nom)

  it('vient du verrou npm, du service worker et des polices', () => {
    expect(noms).toEqual(expect.arrayContaining(['react', 'react-dom', 'dexie', 'lucide-react', 'workbox-precaching', 'Inter']))
  })
  it('n’inclut pas les outils de développement', () => {
    expect(noms).not.toContain('vite')
    expect(noms).not.toContain('eslint')
  })
  it('donne pour chacune sa licence et son texte', () => {
    for (const l of liste) expect(l.licence && l.texte, l.nom).toBeTruthy()
  })
  it('est entièrement compatible', () => expect(controler(liste)).toEqual([]))
})

describe('contrôle qui fait échouer la CI', () => {
  it('signale la dépendance en cause', () => {
    const erreurs = controler([{ nom: 'intrus', version: '1.0.0', licence: 'SSPL-1.0', texte: 'x' }])
    expect(erreurs.join()).toMatch(/intrus.*SSPL-1\.0/)
  })
  it('refuse un texte de licence absent', () => {
    expect(controler([{ nom: 'muet', licence: 'MIT', texte: '' }]).join()).toMatch(/muet/)
  })
  it('repère un module du service worker absent de la liste', () => {
    const sw = '"workbox:core:7.4.0";"workbox:expiration:7.4.0"'
    expect(modulesWorkbox(sw)).toEqual(['workbox-core', 'workbox-expiration'])
    expect(controler(licencesLivrees(racine), sw).join()).toMatch(/workbox-expiration/)
  })
})
