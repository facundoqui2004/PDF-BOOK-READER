import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { BRAND } from './src/lib/brand.ts';

/**
 * URL pública del sitio, sin barra final. Prioridad: BRAND.siteUrl (dominio
 * propio), después la URL de producción de Vercel, y si no hay ninguna, vacío.
 */
function resolveSiteUrl(): string {
  const configured: string = BRAND.siteUrl;
  if (configured) return configured.replace(/\/+$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel.replace(/\/+$/, '')}` : '';
}

const SITE_URL = resolveSiteUrl();
const PUBLIC_PAGES = ['/', '/privacidad', '/terminos'];

/** Completa index.html con los datos de BRAND y agrega las etiquetas sociales. */
function brandHtml(): Plugin {
  return {
    name: 'brand-html',
    transformIndexHtml(html) {
      const meta = (
        key: 'name' | 'property',
        id: string,
        content: string,
      ): HtmlTagDescriptor => ({
        tag: 'meta',
        attrs: { [key]: id, content },
        injectTo: 'head',
      });
      // Open Graph prefiere URLs absolutas; sin dominio queda la ruta relativa.
      const image = `${SITE_URL}/og-image.png`;

      return {
        html: html
          .replaceAll('%BRAND_NAME%', BRAND.name)
          .replaceAll('%BRAND_DESCRIPTION%', BRAND.description)
          .replaceAll('%BRAND_TAGLINE%', BRAND.tagline)
          .replaceAll('%BRAND_SUPPORT_EMAIL%', BRAND.supportEmail),
        tags: [
          meta('property', 'og:type', 'website'),
          meta('property', 'og:locale', 'es_AR'),
          meta('property', 'og:site_name', BRAND.name),
          meta('property', 'og:title', BRAND.name),
          meta('property', 'og:description', BRAND.tagline),
          meta('property', 'og:image', image),
          meta('property', 'og:image:width', '1200'),
          meta('property', 'og:image:height', '630'),
          ...(SITE_URL ? [meta('property', 'og:url', SITE_URL)] : []),
          meta('name', 'twitter:card', 'summary_large_image'),
          meta('name', 'twitter:title', BRAND.name),
          meta('name', 'twitter:description', BRAND.tagline),
          meta('name', 'twitter:image', image),
        ],
      };
    },
  };
}

/** Emite robots.txt y sitemap.xml en el build (el sitemap solo con URL absoluta). */
function seoFiles(): Plugin {
  return {
    name: 'brand-seo-files',
    apply: 'build',
    generateBundle() {
      const lines = ['User-agent: *', 'Allow: /'];
      if (SITE_URL) lines.push(`Sitemap: ${SITE_URL}/sitemap.xml`);
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `${lines.join('\n')}\n`,
      });

      if (SITE_URL) {
        const urls = PUBLIC_PAGES.map(
          (page) => `  <url><loc>${SITE_URL}${page}</loc></url>`,
        ).join('\n');
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
        });
      }
    },
  };
}

export default defineConfig({
  envPrefix: ['VITE_', 'VGOOGLE_'],
  plugins: [
    react(),
    tailwindcss(),
    brandHtml(),
    seoFiles(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'logo.svg',
        'favicon-32.png',
        'apple-touch-icon.png',
        'pwa-192.png',
        'pwa-512.png',
        'pwa-maskable-512.png',
      ],
      manifest: {
        id: '/',
        name: BRAND.name,
        short_name: BRAND.shortName,
        description: BRAND.description,
        lang: 'es',
        categories: ['education', 'productivity', 'books'],
        theme_color: '#18181b',
        background_color: '#fafaf9',
        display: 'standalone',
        start_url: '/biblioteca',
        icons: [
          {
            src: 'pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'logo.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,mjs,wasm}'],
        globIgnores: [
          '**/og-image.png',
          '**/logo-120.png',
          '**/logo-wordmark.svg',
        ],
        navigateFallbackDenylist: [/^\/robots\.txt$/, /^\/sitemap\.xml$/],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
});
