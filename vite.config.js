import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/potager-manager/',
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.js'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
      workbox: {
        // l'application doit se charger entièrement sans réseau : on met tout en cache
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
        navigateFallback: '/potager-manager/index.html',
      },
      manifest: {
        name: 'Potager Manager',
        short_name: 'Potager',
        description: 'Concevoir et suivre un potager en permaculture, hors ligne.',
        lang: 'fr',
        start_url: '/potager-manager/',
        scope: '/potager-manager/',
        theme_color: '#2d5a27',
        background_color: '#1a1f1a',
        display: 'standalone',
        icons: [
          { src: '/potager-manager/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/potager-manager/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/potager-manager/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/potager-manager/favicon.svg', sizes: 'any', type: 'image/svg+xml' }
        ]
      }
    })
  ]
})
