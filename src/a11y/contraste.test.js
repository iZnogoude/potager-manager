// Contraste des couleurs (WCAG 2.1 AA : 4,5:1 pour le texte, 3:1 pour les commandes).
// axe-core ne sait pas le mesurer dans jsdom (pas de rendu) : on le calcule ici
// à partir des variables de src/styles/global.css.
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

const css = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8')
const couleurs = Object.fromEntries(
  [...css.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map(m => [m[1], m[2]])
)
couleurs.blanc = '#ffffff'

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contraste(a, b) {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (clair + 0.05) / (sombre + 0.05)
}

const FONDS = ['bg-0', 'bg-1', 'bg-2', 'bg-3', 'bg-4']
const TEXTES = ['text-0', 'text-1', 'text-2', 'text-3', 'green-0', 'blue-0', 'amber-0', 'red-0', 'ok', 'warn', 'danger']

describe('contraste des couleurs', () => {
  it('les variables de couleur sont lues', () => {
    for (const nom of [...FONDS, ...TEXTES]) expect(couleurs[nom], nom).toBeDefined()
  })

  for (const t of TEXTES) {
    for (const f of FONDS) {
      it(`texte ${t} sur ${f} ≥ 4,5:1`, () => {
        expect(contraste(couleurs[t], couleurs[f])).toBeGreaterThanOrEqual(4.5)
      })
    }
  }

  // Couples texte / fond propres aux composants (cf. les feuilles de style)
  const COUPLES = [
    ['bouton principal', 'blanc', 'green-2'],
    ['bouton principal survolé', 'bg-0', 'green-0'],
    ['bouton destructif', 'blanc', 'danger-bg'],
    ['onglet ou page actif', 'blanc', 'green-2'],
    ['pastille d’étape', 'blanc', 'green-2'],
  ]
  for (const [nom, t, f] of COUPLES) {
    it(`${nom} ≥ 4,5:1`, () => {
      expect(contraste(couleurs[t], couleurs[f])).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('bord des champs ≥ 3:1 sur les fonds de champ (WCAG 1.4.11)', () => {
    for (const f of ['bg-1', 'bg-2', 'bg-3']) {
      expect(contraste(couleurs['control-border'], couleurs[f])).toBeGreaterThanOrEqual(3)
    }
  })
})
