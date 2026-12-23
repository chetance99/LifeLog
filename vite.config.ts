import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// Sub-path deployments (e.g. GitHub Pages project sites at /LifeLog/) set
// VITE_BASE_PATH; local dev and root deployments keep '/'.
const base = process.env.VITE_BASE_PATH || '/'
const withBase = (path: string) => `${base}${path.replace(/^\/+/, '')}`

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'LifeLog — Personal Achievement Journal',
        short_name: 'LifeLog',
        description:
          'A private journal for your achievements, memories, milestones and future goals.',
        theme_color: '#1F3D35',
        background_color: '#F6F3EC',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: withBase('/'),
        scope: withBase('/'),
        categories: ['lifestyle', 'productivity', 'personalization'],
        icons: [
          { src: withBase('/icons/icon-192.png'), sizes: '192x192', type: 'image/png' },
          { src: withBase('/icons/icon-512.png'), sizes: '512x512', type: 'image/png' },
          {
            src: withBase('/icons/icon-maskable-512.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Record an achievement',
            short_name: 'Achievement',
            url: withBase('/achievements/new'),
            icons: [{ src: withBase('/icons/icon-192.png'), sizes: '192x192' }],
          },
          {
            name: 'Write a journal entry',
            short_name: 'Journal',
            url: withBase('/journal/new'),
            icons: [{ src: withBase('/icons/icon-192.png'), sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    // Keep long-lived vendor code in stable chunks so app edits do not
    // invalidate the whole bundle, and heavy editor/chart libraries stay in
    // lazily loaded chunks.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'chakra-vendor',
              test: /[\\/]node_modules[\\/](@chakra-ui|@emotion|@ark-ui|@zag-js|next-themes)[\\/]/,
              priority: 20,
            },
            {
              name: 'data-vendor',
              test: /[\\/]node_modules[\\/](@supabase|@tanstack|zod|react-hook-form|@hookform|zustand|date-fns|idb|client-zip)[\\/]/,
              priority: 20,
            },
            {
              name: 'editor-vendor',
              test: /[\\/]node_modules[\\/](@tiptap|prosemirror-[^\\/]+)[\\/]/,
              priority: 10,
            },
            {
              name: 'charts-vendor',
              test: /[\\/]node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    css: false,
  },
})
