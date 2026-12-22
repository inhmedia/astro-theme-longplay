/**
 * URL helpers. Every internal link goes through `href()` so the theme also
 * works when deployed under a sub-path (set `base` in astro.config.mjs).
 */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefix a site-relative path with the configured base. External links pass through. */
export function href(path: string): string {
  if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}

/** Absolute URL for canonical tags, feeds and JSON-LD. */
export function absolute(path: string, site: URL | string): string {
  return new URL(href(path), site).toString();
}

export const paths = {
  home: () => '/',
  episodes: () => '/episodes/',
  episode: (episode: { id: string }) => `/episodes/${episode.id}/`,
  chapters: (episode: { id: string }) => `/episodes/${episode.id}/chapters.json`,
  page: (page: { id: string }) => `/${page.id}/`,
  feed: () => '/podcast.xml',
};
