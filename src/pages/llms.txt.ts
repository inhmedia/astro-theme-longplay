/**
 * llms.txt: a plain-text map of the site for language models
 * (https://llmstxt.org). Every episode with its description, then the pages.
 */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getEpisodes } from '../lib/content';
import { label } from '../lib/episode';
import { absolute, href, paths } from '../lib/urls';
import { site } from '../site.config';

export const GET: APIRoute = async ({ site: origin }) => {
  const url = (path: string) => absolute(path, origin ?? site.url);
  const episodes = (await getEpisodes()).filter((episode) => !episode.data.noindex);
  const pages = (await getCollection('pages')).filter((page) => !page.data.noindex);
  const line = (text: string) => text.replace(/\s+/g, ' ').trim();

  const lines = [`# ${site.title}`, '', `> ${line(site.description)}`, ''];

  if (episodes.length) {
    lines.push('## Episodes', '');
    for (const { id, data } of episodes) {
      const name = [label(data), data.title].filter(Boolean).join(': ');
      const transcript = data.transcript ? ` ([transcript](${new URL(href(data.transcript), origin ?? site.url)}))` : '';
      lines.push(`- [${name}](${url(paths.episode({ id }))}): ${line(data.description)}${transcript}`);
    }
    lines.push('');
  }

  if (site.hosts.length) {
    lines.push('## Hosts', '', ...site.hosts.map((host) => `- ${host.name}: ${line([host.bio, host.more].filter(Boolean).join(' '))}`), '');
  }

  lines.push('## Optional', '');
  for (const page of pages) {
    lines.push(`- [${page.data.title}](${url(paths.page(page))})${page.data.description ? `: ${line(page.data.description)}` : ''}`);
  }
  lines.push(`- [Podcast feed](${url(paths.feed())}): RSS, every episode, newest first`, '');

  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
