import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { VitePWA } from 'vite-plugin-pwa'

// Deux livrables homogènes avec les apps de référence :
// - `npm run build`      -> PWA installable (dist/) connectable directement à Supabase
// - `npm run build:demo` -> démo autonome en un fichier HTML (dist-demo/index.html)
export default defineConfig(({ mode }) =>
  mode === 'demo'
    ? {
        plugins: [react(), viteSingleFile()],
        build: {
          target: 'es2020',
          outDir: 'dist-demo',
          cssCodeSplit: false,
          assetsInlineLimit: 100000000
        }
      }
    : {
        plugins: [
          react(),
          VitePWA({
            registerType: 'autoUpdate',
            injectRegister: false,
            includeAssets: ['logo-spr-2021.webp'],
            manifest: {
              name: 'Stade Poitevin Rugby · Performance',
              short_name: 'SPR Perf',
              lang: 'fr',
              start_url: '/',
              display: 'standalone',
              background_color: '#0B0C0E',
              theme_color: '#0B0C0E',
              description:
                'Pilotage sportif, médical, Carton Bleu FFR, tests physiques terrain et matchs · Stade Poitevin Rugby 2026-2027',
              icons: [
                { src: 'logo-spr-2021.webp', sizes: '512x512', type: 'image/webp' }
              ]
            },
            workbox: {
              navigateFallback: '/index.html',
              globPatterns: ['**/*.{js,css,html,png,svg,webp,woff2}'],
              maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              cleanupOutdatedCaches: true,
              skipWaiting: true,
              clientsClaim: true
            }
          })
        ],
        build: { target: 'es2020', outDir: 'dist' }
      }
)
