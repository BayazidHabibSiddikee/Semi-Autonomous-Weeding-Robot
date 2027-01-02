import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Manifest } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'AgriFarma — Engineering & Farm Sandbox',
        short_name: 'AgriFarma',
        description:
          'Engineering-driven agricultural robotics sandbox with 3D snap-grid rover building, visual node programming, farm progression, and Firebase sync.',
        theme_color: '#174D36',
        background_color: '#F5F2E8',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2,wasm}'],
        // Reference media and the separate 3D game are downloaded on demand.
        globIgnores: ['**/rigid-lab-v1.wasm', '**/mechacore-v3.wasm', '**/media/**', '**/farm-game/**'],
        manifestTransforms: [async (entries) => {
          // Precache only the static dependency graph of the playable farm.
          // Dynamic lab imports stay available through the runtime cache below.
          const manifest = JSON.parse(await readFile(resolve('dist/.vite/manifest.json'), 'utf8')) as Manifest;
          const files = new Set<string>();
          const visited = new Set<string>();
          const visit = (key: string) => {
            if (visited.has(key)) return;
            const chunk = manifest[key];
            if (!chunk) throw new Error(`Missing farm precache manifest entry: ${key}`);
            visited.add(key);
            files.add(chunk.file);
            for (const file of [...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
            for (const dependency of chunk.imports ?? []) visit(dependency);
          };
          visit('index.html');
          // Rollup may emit the farm as a shared chunk when its workspaces are split.
          const farm = Object.entries(manifest).find(([key, chunk]) =>
            key === 'src/components/SharedFarm.tsx' || /(?:^|\/)SharedFarm-[^/]+\.js$/.test(chunk.file));
          if (!farm) throw new Error('Missing playable farm chunk in web manifest');
          visit(farm[0]);
          // Cache the playable workspaces for first use offline. Engineering labs
          // and their large runtimes remain on demand.
          for (const name of ['FarmMarket','FarmStudio','FarmPath','BuildingDesigner','YardDecorEditor',
            'RoverAssembler','RoverProgrammer','RoverLibrary','EngineeringLab']) {
            const entry=Object.entries(manifest).find(([key,chunk])=>key===`src/components/${name}.tsx` ||
              new RegExp(`(?:^|/)${name}-[^/]+\\.js$`).test(chunk.file));
            if(!entry) throw new Error(`Missing offline farm workspace: ${name}`);
            visit(entry[0]);
          }
          return { manifest: entries.filter(({ url }) => !url.startsWith('assets/') || files.has(url)) };
        }],
        navigateFallbackDenylist: [/^\/farm-game\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'agrifarma-on-demand-assets',
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin &&
              (url.pathname.endsWith('/rigid-lab-v1.wasm') || url.pathname.endsWith('/mechacore-v3.wasm') ||
                /\/media\/[^/]+\.(png|jpe?g|webp)$/i.test(url.pathname)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'agrifarma-optional-media',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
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
        enabled: true,
        type: 'module',
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          d3: ['d3'],
        },
      },
    },
  },
});
