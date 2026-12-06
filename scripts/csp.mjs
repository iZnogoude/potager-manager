// Politique de sécurité du contenu (CSP) du build, dérivée de la liste des destinations
// réseau (src/data/destinations-reseau.json). Seules les destinations « actif » ouvrent
// quelque chose ; sans fonction réseau livrée, aucune connexion externe n'est permise.

export function hotesActifs(destinations, directive) {
  return destinations
    .filter(d => d.statut === 'actif' && d.directive === directive)
    .flatMap(d => d.hotes)
}

export function construireCsp(destinations) {
  const connect = hotesActifs(destinations, 'connect-src')
  const images = hotesActifs(destinations, 'img-src')
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // attributs style générés par React
    ['img-src', "'self'", 'data:', 'blob:', ...images].join(' '),
    "font-src 'self'",
    ['connect-src', "'self'", ...connect].join(' '),
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/** Valeur d'une directive dans une CSP, sous forme de liste de sources. */
export function directive(csp, nom) {
  const ligne = csp.split(';').map(s => s.trim()).find(s => s.startsWith(nom + ' '))
  return ligne ? ligne.split(/\s+/).slice(1) : null
}
