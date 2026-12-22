// @ts-check
import { satteri } from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { baseLinks, isIndexed, readBase } from './src/lib/base-links.mjs';
import { builtCheck } from './src/lib/built-check.ts';
import { scrollableTables } from './src/lib/scrollable-tables.mjs';
import { site } from './src/site.config.ts';

// https://astro.build/config
export default defineConfig({
  site: site.url,
  trailingSlash: 'always',
  markdown: {
    // Code in show notes takes the colors of the theme.
    syntaxHighlight: false,
    processor: satteri({ hastPlugins: [baseLinks, scrollableTables] }),
  },
  integrations: [
    readBase,
    mdx(),
    // Pages that set `noindex: true` stay out of the sitemap.
    sitemap({ filter: isIndexed }),
    builtCheck(),
  ],
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Caprasimo',
      cssVariable: '--font-caprasimo',
      weights: [400],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['serif'],
    },
    {
      // One variable file covers every weight.
      provider: fontProviders.fontsource(),
      name: 'Hanken Grotesk',
      cssVariable: '--font-hanken-grotesk',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
    },
  ],
});
