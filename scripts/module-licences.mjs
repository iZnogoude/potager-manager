// Module `virtual:licences` : ce que l'écran « À propos » affiche, lu dans le dépôt au build.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { licencesLivrees } from './licences.mjs'

export function informationsLicences(racine) {
  const { version, repository } = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'))
  return {
    version,
    depot: repository.url,
    texteLicence: readFileSync(join(racine, 'LICENSE'), 'utf8'),
    dependances: licencesLivrees(racine),
  }
}

export function moduleLicences(racine = fileURLToPath(new URL('..', import.meta.url))) {
  return {
    name: 'potager-licences',
    resolveId: id => (id === 'virtual:licences' ? '\0virtual:licences' : null),
    load(id) {
      if (id !== '\0virtual:licences') return null
      return Object.entries(informationsLicences(racine))
        .map(([nom, valeur]) => `export const ${nom} = ${JSON.stringify(valeur)}`).join('\n')
    },
  }
}
