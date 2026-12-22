/**
 * JSON-LD helpers. Every node gets a stable `@id` so the graph links up:
 * WebSite → Organization (publisher), PodcastSeries → Person (hosts),
 * PodcastEpisode → PodcastSeries.
 */
import { type Host, site } from '../site.config.ts';
import { isRemote } from './audio.ts';
import { audioOf, type Episode } from './content.ts';
import { period } from './clock.ts';
import { absolute, paths } from './urls.ts';

type Node = Record<string, unknown>;
type Origin = URL | string;

const home = (origin: Origin) => absolute(paths.home(), origin);
const slug = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

export const ids = {
  website: (origin: Origin) => `${home(origin)}#website`,
  organization: (origin: Origin) => `${home(origin)}#organization`,
  series: (origin: Origin) => `${home(origin)}#podcast`,
  host: (host: Host, origin: Origin) => `${home(origin)}#${slug(host.name)}`,
  webpage: (canonical: string) => `${canonical}#webpage`,
  episode: (canonical: string) => `${canonical}#episode`,
  breadcrumb: (canonical: string) => `${canonical}#breadcrumb`,
};

/** The nodes every page has: the site, its owner, the show and its hosts. */
export function showNodes(origin: Origin, artwork?: string): Node[] {
  // A link to an app's front page says nothing about this show, so it isn't one of its profiles.
  const profiles = site.follow.map((link) => link.href).filter((href) => isRemote(href) && new URL(href).pathname !== '/');
  const hosts = site.hosts.map((host) => ({ '@id': ids.host(host, origin) }));
  return [
    {
      '@type': 'WebSite',
      '@id': ids.website(origin),
      url: home(origin),
      name: site.title,
      description: site.description,
      inLanguage: site.locale,
      publisher: { '@id': ids.organization(origin) },
    },
    {
      '@type': 'Organization',
      '@id': ids.organization(origin),
      name: site.podcast.owner.name,
      url: home(origin),
      ...(artwork && { logo: { '@type': 'ImageObject', url: artwork } }),
    },
    {
      '@type': 'PodcastSeries',
      '@id': ids.series(origin),
      name: site.title,
      url: home(origin),
      description: site.description,
      inLanguage: site.locale,
      webFeed: absolute(paths.feed(), origin),
      genre: site.podcast.category.sub ?? site.podcast.category.name,
      ...(artwork && { image: artwork }),
      ...(hosts.length && { author: hosts }),
      publisher: { '@id': ids.organization(origin) },
      ...(profiles.length && { sameAs: profiles }),
    },
    ...site.hosts.map((host) => ({
      '@type': 'Person',
      '@id': ids.host(host, origin),
      name: host.name,
      description: [host.bio, host.more].filter(Boolean).join(' '),
      ...(host.url && { url: host.url }),
    })),
  ];
}

/** An episode, with its audio file and its guests. */
export function episodeNode(episode: Episode, canonical: string, origin: Origin, image: string): Node {
  const { data } = episode;
  const audio = audioOf(episode);
  return {
    '@type': 'PodcastEpisode',
    '@id': ids.episode(canonical),
    name: data.title,
    url: canonical,
    description: data.description,
    datePublished: data.pubDate.toISOString(),
    duration: period(data.duration),
    inLanguage: site.locale,
    image,
    ...(data.number !== undefined && { episodeNumber: data.number }),
    ...(data.season !== undefined && { partOfSeason: { '@type': 'PodcastSeason', seasonNumber: data.season } }),
    partOfSeries: { '@id': ids.series(origin) },
    associatedMedia: {
      '@type': 'AudioObject',
      contentUrl: new URL(audio.src, origin).toString(),
      encodingFormat: audio.type,
      contentSize: String(audio.bytes),
      duration: period(data.duration),
    },
    ...(data.guests.length && {
      contributor: data.guests.map((guest) => ({
        '@type': 'Person',
        name: guest.name,
        ...(guest.role && { jobTitle: guest.role }),
        ...(guest.url && { url: guest.url }),
      })),
    }),
    mainEntityOfPage: { '@id': ids.webpage(canonical) },
  };
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbNode(canonical: string, crumbs: Crumb[], origin: Origin): Node {
  return {
    '@type': 'BreadcrumbList',
    '@id': ids.breadcrumb(canonical),
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absolute(crumb.path, origin),
    })),
  };
}
