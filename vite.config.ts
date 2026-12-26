import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isGitHubPages = process.env.GITHUB_PAGES === 'true';

export default defineConfig(() => {
  return {
    base: isGitHubPages ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Icons in public/ are already precached via workbox.globPatterns; keep empty to avoid duplicate entries
        includeAssets: [],
        manifest: {
          id: isGitHubPages ? './' : '/',
          name: 'Pronto — Promemoria e Lista della Spesa',
          short_name: 'Pronto',
          description:
            'Promemoria vocali con data automatica, attività urgenti e liste della spesa condivise tramite codice.',
          lang: 'it',
          theme_color: '#1D4ED8',
          background_color: '#F6F6F4',
          display: 'standalone',
          start_url: isGitHubPages ? './' : '/',
          scope: isGitHubPages ? './' : '/',
          shortcuts: [
            {
              name: 'Lista della Spesa',
              short_name: 'Spesa',
              description: 'Apri subito la lista della spesa',
              url: isGitHubPages ? './?vista=spesa' : '/?vista=spesa',
              icons: [{src: isGitHubPages ? 'pwa-192x192.png' : '/pwa-192x192.png', sizes: '192x192'}],
            },
            {
              name: 'Nuova voce vocale',
              short_name: 'Detta',
              description: 'Aggiungi un promemoria a voce',
              url: isGitHubPages ? './?azione=detta' : '/?azione=detta',
              icons: [{src: isGitHubPages ? 'pwa-192x192.png' : '/pwa-192x192.png', sizes: '192x192'}],
            },
            {
              name: 'Condividi o unisciti',
              short_name: 'Condividi',
              description: 'Inserisci un codice o condividi una lista',
              url: isGitHubPages ? './?vista=condividi' : '/?vista=condividi',
              icons: [{src: isGitHubPages ? 'pwa-192x192.png' : '/pwa-192x192.png', sizes: '192x192'}],
            },
          ],
          icons: [
            {
              src: isGitHubPages ? 'pwa-192x192.png' : '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: isGitHubPages ? 'pwa-512x512.png' : '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: isGitHubPages ? 'pwa-maskable-512x512.png' : '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
