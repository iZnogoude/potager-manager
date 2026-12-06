// Vérification d'accessibilité automatique (axe-core) pour les tests de composants.
// Le contraste des couleurs n'est pas mesurable dans jsdom (pas de rendu) : il est
// contrôlé à part, sur les variables de couleur de global.css (contraste.test.js).
import axe from 'axe-core'

export async function violations(conteneur) {
  const res = await axe.run(conteneur, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  })
  return res.violations.map(v => `${v.id} : ${v.help} — ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)
}

// jsdom n'a ni ResizeObserver ni rendu canvas : le plan lui-même est hors périmètre
// (CDC §5), on le remplace par des doublures inertes pour pouvoir monter l'application.
export function doublures() {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get: (_, p) => (p === 'canvas' ? null : () => ({ width: 0 })),
    set: () => true,
  })
}
