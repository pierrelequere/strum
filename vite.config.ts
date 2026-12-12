import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { alphaTab } from '@coderline/alphatab-vite';
import type { Plugin } from 'vite';

// Précharge les deux polices du premier écran : moins d'attente, moins de sauts de mise en page.
function preloadFonts(): Plugin {
  return {
    name: 'koa-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((f) =>
          /(fraunces-latin-opsz-normal|ibm-plex-sans-latin-400-normal).*\.woff2$/.test(f)
        );
        return files.map((f) => ({
          tag: 'link',
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: base + f },
          injectTo: 'head' as const
        }));
      }
    }
  };
}

// BASE permet de servir Koa dans un sous-dossier (ex. GitHub Pages : BASE=/koa/).
const base = process.env.BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    svelte(),
    alphaTab(),
    preloadFonts(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Koa — ukulélé et guitare',
        short_name: 'Koa',
        description: 'Apprendre le ukulélé ou la guitare avec de vraies chansons. Accords, lecteur de chansons, exercices, accordeur. Fonctionne hors ligne.',
        lang: 'fr',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#F4EFE6',
        theme_color: '#F4EFE6',
        categories: ['music', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ],
        shortcuts: [
          { name: 'Chansons', url: `${base}chansons` },
          { name: 'Accordeur', url: `${base}outils` }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,cho,webmanifest,json,sf2,gp3}'],
        globIgnores: ['**/font/Bravura.svg', '**/soundfont/sonivox.sf3', '**/bibliotheque/*.gp3'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        // Le modèle d'accords (5,7 Mo) n'est pas préchargé : il est gardé en cache à sa première utilisation.
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.includes('/models/'), handler: 'CacheFirst', options: { cacheName: 'koa-modeles', expiration: { maxEntries: 4 } } },
          // Bibliothèque Guitar Pro : chaque morceau ouvert reste disponible hors ligne
          { urlPattern: ({ url }) => url.pathname.includes('/bibliotheque/') && url.pathname.endsWith('.gp3'), handler: 'CacheFirst', options: { cacheName: 'koa-bibliotheque', expiration: { maxEntries: 200 } } }
        ]
      }
    })
  ],
  build: { target: 'es2020', cssMinify: true, chunkSizeWarningLimit: 1600 }
});
