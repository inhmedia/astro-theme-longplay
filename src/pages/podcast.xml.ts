/**
 * The podcast feed: what you submit to Apple Podcasts, Spotify and the rest.
 * Apple's list of tags: https://podcasters.apple.com/support/823-podcast-requirements
 */
import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { render } from 'astro:content';
import { audioOf, type Episode, getEpisodes } from '../lib/content';
import { artworkProblem, feedPicture, showArtwork } from '../lib/pictures';
import { absoluteLinks, attributes, escapeXml, joinNames } from '../lib/text';
import { absolute, href, paths } from '../lib/urls';
import { site } from '../site.config';

/** `<name attributes>text</name>`, or nothing when there's no text and no attributes. */
const tag = (name: string, text?: string | number | false, values: Record<string, string | number | undefined> = {}) => {
  const inside = text === undefined || text === false || text === '' ? '' : escapeXml(String(text));
  const attrs = attributes(values);
  return inside || attrs ? `<${name}${attrs}>${inside}</${name}>` : '';
};

/** The episodes that have the same value, in groups. */
const sharing = (episodes: Episode[], value: (episode: Episode) => string) =>
  [...Map.groupBy(episodes, value)].filter(([, group]) => group.length > 1).map(([shared, group]) => ({ shared, names: joinNames(group.map(({ id }) => `"${id}"`)) }));

export const GET: APIRoute = async ({ site: configured }) => {
  const origin = configured ?? new URL(site.url);
  const full = (address: string) => new URL(address, origin).toString();
  const { podcast } = site;
  const episodes = await getEpisodes();
  const container = await AstroContainer.create();

  const warning = artworkProblem();
  if (warning) console.warn(`[longplay] ${warning}`);

  /** The permanent id. Apps treat an episode with a new one as a new episode. */
  const guidOf = (episode: Episode) => episode.data.guid ?? absolute(paths.episode(episode), origin);
  for (const { shared, names } of sharing(episodes, guidOf)) throw new Error(`Episodes ${names} have the same guid, ${shared}. Podcast apps would show only one of them.`);
  for (const { shared, names } of sharing(episodes, ({ data }) => data.audio)) console.warn(`[longplay] Episodes ${names} have the same audio, ${shared}. That's fine for a rerun.`);

  const artwork = showArtwork();
  const picture = artwork && full(await feedPicture(artwork));
  const home = absolute(paths.home(), origin);

  const item = async (episode: Episode) => {
    const { data } = episode;
    const page = absolute(paths.episode(episode), origin);
    const audio = audioOf(episode);
    const notes = episode.body?.trim() ? absoluteLinks(await container.renderToString((await render(episode)).Content), page).trim() : '';
    // Apps want a cover as large as the show artwork. A smaller one is left out, and they show the show's.
    const cover = data.cover && Math.min(data.cover.width, data.cover.height) >= 1400 ? full(await feedPicture(data.cover)) : undefined;
    return {
      title: data.title,
      link: page,
      pubDate: data.pubDate,
      description: data.description,
      content: notes || `<p>${escapeXml(data.description)}</p>`,
      customData: [
        tag('guid', guidOf(episode), { isPermaLink: data.guid ? 'false' : 'true' }),
        tag('enclosure', undefined, { url: full(audio.src), length: audio.bytes, type: audio.type }),
        tag('itunes:title', data.title),
        tag('itunes:duration', Math.round(data.duration)),
        tag('itunes:explicit', String(data.explicit ?? podcast.explicit)),
        tag('itunes:episodeType', data.type),
        tag('itunes:season', data.season),
        // Apple wants a number above 0, so episode 0 has none.
        tag('itunes:episode', data.number || undefined),
        cover && tag('itunes:image', undefined, { href: cover }),
        data.transcript && tag('podcast:transcript', undefined, { url: full(href(data.transcript)), type: 'text/vtt', language: site.locale }),
        data.chapters.length > 0 && tag('podcast:chapters', undefined, { url: absolute(paths.chapters(episode), origin), type: 'application/json+chapters' }),
        ...data.guests.map((guest) => tag('podcast:person', guest.name, { role: 'guest', href: guest.url })),
      ]
        .filter(Boolean)
        .join(''),
    };
  };

  const { name, sub } = podcast.category;
  const owner = tag('itunes:name', podcast.owner.name) + tag('itunes:email', podcast.owner.email);
  return rss({
    title: site.title,
    description: site.description,
    site: home,
    trailingSlash: true,
    xmlns: {
      atom: 'http://www.w3.org/2005/Atom',
      itunes: 'http://www.itunes.com/dtds/podcast-1.0.dtd',
      podcast: 'https://podcastindex.org/namespace/1.0',
    },
    customData: [
      tag('atom:link', undefined, { href: absolute(paths.feed(), origin), rel: 'self', type: 'application/rss+xml' }),
      tag('language', site.locale),
      tag('copyright', `© ${new Date().getFullYear()} ${podcast.owner.name}`),
      picture && `<image>${tag('url', picture)}${tag('title', site.title)}${tag('link', home)}</image>`,
      tag('itunes:author', joinNames(site.hosts.map((host) => host.name)) || podcast.owner.name),
      `<itunes:owner>${owner}</itunes:owner>`,
      tag('itunes:type', podcast.type),
      tag('itunes:explicit', String(podcast.explicit)),
      picture && tag('itunes:image', undefined, { href: picture }),
      `<itunes:category${attributes({ text: name })}>${tag('itunes:category', undefined, { text: sub })}</itunes:category>`,
      tag('itunes:new-feed-url', podcast.moved && absolute(paths.feed(), origin)),
      tag('podcast:guid', podcast.guid),
      ...site.hosts.map((host) => tag('podcast:person', host.name, { role: 'host', href: host.url })),
    ]
      .filter(Boolean)
      .join(''),
    items: await Promise.all(episodes.map(item)),
  });
};
