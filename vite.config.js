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
      manifest: {
        name: 'Potager Manager',
        short_name: 'Potager',
        theme_color: '#2d5a27',
        background_color: '#1a1f1a',
        display: 'standalone',
        icons: [
          { src: '/potager-manager/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/potager-manager/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    })
  ]
})
