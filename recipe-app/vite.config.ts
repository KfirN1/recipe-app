import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from /recipe-app/
const base = '/recipe-app/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      pwaAssets: { config: true },
      manifest: {
        name: 'מתכונים',
        short_name: 'מתכונים',
        description: 'שמירת מתכונים מטיקטוק, אינסטגרם, אתרים ומהמטבח שלך',
        lang: 'he',
        dir: 'rtl',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#f0f7f5',
        theme_color: '#0f766e',
        // Android: lets users pick this app from the share sheet (e.g. in TikTok).
        // iOS ignores share_target.
        share_target: {
          action: base,
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        navigateFallback: `${base}index.html`,
        runtimeCaching: [
          {
            // Recipes and shopping list: fresh when online, last copy when offline.
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/rest/v1/'),
            handler: 'NetworkFirst',
            method: 'GET',
            options: { cacheName: 'supabase-rest', networkTimeoutSeconds: 4, expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/'),
            handler: 'CacheFirst',
            options: { cacheName: 'supabase-images', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  // The app imports the caption parser from the import-recipe Edge Function (one copy of the rules).
  server: { fs: { allow: ['.', '../supabase/functions/import-recipe'] } },
  test: {
    include: ['src/**/*.test.ts', '../supabase/functions/**/*.test.ts'],
  },
})
