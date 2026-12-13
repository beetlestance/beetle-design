import process from 'node:process';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { cspHeader } from './csp-header.mjs';
import { remarkBaseLinks } from './remark-base-links.mjs';

// In the app the docs are served under /docs; the public build sets DOCS_SITE and DOCS_BASE.
// An empty DOCS_BASE (a site at the root of its domain) means '/'.
const base = process.env.DOCS_BASE === undefined ? '/docs' : process.env.DOCS_BASE || '/';
// "Open Beetle Design" in the header: the app root when the docs ship inside the app, and
// DOCS_APP_URL on the public build (no link when it is empty or unset).
const appUrl = process.env.DOCS_APP_URL ?? (process.env.DOCS_BASE === undefined ? '/' : '');

export default defineConfig({
  site: process.env.DOCS_SITE,
  base,
  trailingSlash: 'always',
  // Styles go to files, never inline, so the CSP needs no style hashes for them.
  build: { inlineStylesheets: 'never' },
  // Never inline assets as data: URLs; the CSP allows fonts and images from 'self' only.
  vite: { build: { assetsInlineLimit: 0 }, define: { 'import.meta.env.DOCS_APP_URL': JSON.stringify(appUrl) } },
  markdown: { processor: unified({ remarkPlugins: [remarkBaseLinks(base)] }) },
  integrations: [
    starlight({
      title: 'Beetle Design',
      description: 'A self-hosted workbench for reviewing every screen and state of a product.',
      logo: { dark: './src/assets/panes-dark.svg', light: './src/assets/panes-light.svg' },
      favicon: '/favicon.svg',
      components: { Search: './src/components/Search.astro', SocialIcons: './src/components/AppLink.astro' },
      customCss: ['@fontsource-variable/geist', './src/styles/theme.css'],
      expressiveCode: {
        themes: ['github-dark-default', 'github-light-default'],
        styleOverrides: { borderRadius: '8px' },
      },
      plugins: [starlightLinksValidator({ errorOnLocalLinks: false, errorOnRelativeLinks: false })],
      sidebar: [
        { label: 'Start', items: [{ autogenerate: { directory: 'start' } }] },
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Concepts', items: [{ autogenerate: { directory: 'concepts' } }] },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
      ],
      lastUpdated: false,
      pagination: true,
    }),
    cspHeader(),
  ],
});
