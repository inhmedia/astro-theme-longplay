// Support for `base` in astro.config.mjs, for a site that lives in a subfolder.
// Astro leaves the addresses in Markdown as you wrote them, so a link to
// `/about/` would leave the subfolder. This adds the base to them.

import { existsSync, readFileSync } from 'node:fs';

let base = '';
let output = new URL('../../dist/', import.meta.url);

/** Reads the final `base`, including one passed as `astro build --base`. */
export const readBase = {
  name: 'longplay:read-base',
  hooks: {
    /** @param {{ config: import('astro').AstroConfig }} options */
    'astro:config:done': ({ config }) => {
      base = config.base.replace(/\/$/, '');
      output = config.outDir;
    },
  },
};

/** The path of a page address without the base, e.g. `/about/`. @param {string} address */
function pathWithoutBase(address) {
  const { pathname } = new URL(address);
  return base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
}

/**
 * Whether a page belongs in the sitemap. The sitemap is made after the pages
 * are, so this reads the page's own robots tag and the two always agree.
 * @param {string} address
 */
export function isIndexed(address) {
  const page = new URL(`.${pathWithoutBase(address)}index.html`, output);
  return !existsSync(page) || !/<meta name="robots" content="noindex/.test(readFileSync(page, 'utf8'));
}

/**
 * A Sätteri plugin (Astro's default Markdown processor) for links and images
 * whose address starts at the site root. Ones that already have the base stay.
 * @type {import('satteri').HastPluginDefinition}
 */
export const baseLinks = {
  name: 'longplay:base-links',
  element: {
    filter: ['a', 'img'],
    visit(node, ctx) {
      const key = node.tagName === 'a' ? 'href' : 'src';
      const address = node.properties[key];
      if (!base || typeof address !== 'string' || !/^\/(?!\/)/.test(address)) return;
      if (address === base || address.startsWith(`${base}/`)) return;
      ctx.setProperty(node, key, base + address);
    },
  },
};
