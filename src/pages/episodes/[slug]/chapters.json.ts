/**
 * An episode's chapters for podcast apps, in the Podcasting 2.0 format:
 * https://github.com/Podcastindex-org/podcast-namespace/blob/main/chapters/jsonChapters.md
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { type Episode, getEpisodes } from '../../../lib/content';
import { absolute, paths } from '../../../lib/urls';
import { site } from '../../../site.config';

export const getStaticPaths = (async () =>
  (await getEpisodes()).filter((episode) => episode.data.chapters.length).map((episode) => ({ params: { slug: episode.id }, props: { episode } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ episode: Episode }> = ({ props: { episode }, site: origin }) => {
  const { title, chapters } = episode.data;
  const url = absolute(paths.episode(episode), origin ?? site.url);
  const data = { version: '1.2.0', title, podcastName: site.title, url, chapters: chapters.map((chapter) => ({ startTime: chapter.at, title: chapter.title })) };
  return new Response(`${JSON.stringify(data, null, 2)}\n`, { headers: { 'Content-Type': 'application/json+chapters' } });
};
