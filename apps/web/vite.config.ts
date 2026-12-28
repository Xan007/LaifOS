import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: Boolean(process.env.TAURI_ENV_PLATFORM),
      injectRegister: false,
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192.png', 'pwa-512.png', 'pwa-maskable-512.png'],
      manifest: {
        name: 'LaifOS',
        short_name: 'LaifOS',
        description: 'Diario y espacio personal cifrado E2EE.',
        display: 'standalone',
        start_url: '/',
        share_target: {
          action: '/',
          method: 'GET',
          params: {
            title: 'sharedTitle',
            text: 'sharedText',
            url: 'sharedUrl',
          },
        },
        theme_color: '#18191e',
        background_color: '#18191e',
        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        importScripts: ['/push-sw.js'],
        skipWaiting: false,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm}', 'workout/*.wav'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api(?:\/|$)/],
        globIgnores: ['**/api/**', 'assets/android-adapter-*.js', 'assets/desktop-adapter-*.js', 'assets/native-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url, request }) => url.pathname.startsWith('/api/') || request.headers.has('Authorization'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Keep lazy native SDK chunks out of the browser's offline cache.
        chunkFileNames(chunk) {
          const native = chunk.moduleIds.some((id) => /\/node_modules\/(@capacitor|@tauri-apps)\//.test(id));
          return native && !chunk.name.endsWith('-adapter')
            ? 'assets/native-[name]-[hash].js'
            : 'assets/[name]-[hash].js';
        },
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (/\/(@tiptap|prosemirror-[^/]+)\//.test(id)) return 'editor';
          if (/\/(motion|motion-dom|motion-utils|framer-motion)\//.test(id)) return 'motion';
          if (id.includes('/hash-wasm/')) return 'hash-wasm';
          if (id.includes('/zod/')) return 'validation';
        },
      },
    },
  },
  server: {
    watch: { ignored: ['**/*.tsbuildinfo'] },
    port: 5173,
    host: true,
    proxy: {
      '/api/v1/voice': 'http://127.0.0.1:8787',
    },
  },
});
