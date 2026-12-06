import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist/', 'node_modules/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/prop-types': 'off',
      // Dette existante au 06/12/2026 : ces règles sont en avertissement pour ne pas
      // bloquer la CI sur du code antérieur au lint. `npm run lint` plafonne le nombre
      // d'avertissements (--max-warnings) : il ne peut que baisser. Voir CONTRIBUTING.md.
      'no-unused-vars': 'warn',
      'react/no-unescaped-entities': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
  {
    files: ['*.config.js', 'scripts/**', 'src/test/**', '**/*.test.{js,jsx}'],
    languageOptions: { globals: { ...globals.node } },
  },
]
