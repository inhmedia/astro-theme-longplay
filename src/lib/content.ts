/** Everything the pages ask of the content: the episodes, their files, and what the home page has. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publicDir } from 'astro:config/server';
import { type CollectionEntry, getCollection } from 'astro:content';
import { site } from '../site.config.ts';
import { audioFormat, audioType, isRemote } from './audio.ts';
import { dateText } from './text.ts';
import { href } from './urls.ts';
import { parseVtt, type Turn, turns } from './vtt.ts';

export type Episode = CollectionEntry<'episodes'>;
export type Page = CollectionEntry<'pages'>;

const problem = (episode: Episode, message: string) => new Error(`Episode "${episode.id}": ${message}`);

/** Every episode, newest first. On one day, the later season and the higher number come first. Drafts only show in `npm run dev`. */
export async function getEpisodes(): Promise<Episode[]> {
  const episodes = await getCollection('episodes', ({ data }) => import.meta.env.DEV || !data.draft);
  for (const episode of episodes) {
    if (episode.filePath?.endsWith('.mdx')) throw problem(episode, `it is an MDX file, and podcast apps can't show components. Rename it to ${episode.id}.md.`);
    if (/^\d+$/.test(episode.id)) throw problem(episode, `its file name is only a number, and /episodes/${episode.id}/ could be a page of the episode list. Add a word to the name, such as ${episode.id}-harbor-pilots.md.`);
    if (episode.id.includes('/')) throw problem(episode, 'it is in a subfolder. Move the file straight into src/content/episodes/.');
  }
  return episodes.sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf() || (b.data.season ?? 0) - (a.data.season ?? 0) || (b.data.number ?? 0) - (a.data.number ?? 0) || a.id.localeCompare(b.id),
  );
}

/** Whether the show has more than one season, so lists have to say which. */
export async function hasSeasons(): Promise<boolean> {
  return new Set((await getEpisodes()).map(({ data }) => data.season).filter(Boolean)).size > 1;
}

/** Where a file in public/ is on disk. */
const onDisk = (path: string) => fileURLToPath(new URL(`.${encodeURI(path.startsWith('/') ? path : `/${path}`)}`, new URL(publicDir)));

/** The episode's audio: its address on the page, size in bytes, type, and what to call it. */
export function audioOf(episode: Episode): { src: string; bytes: number; type: string; format: string } {
  const { audio, audioBytes } = episode.data;
  const type = episode.data.audioType ?? audioType(audio);
  if (!type) throw problem(episode, `the name of its audio file, ${audio}, doesn't say what type it is. Add audioType, such as audio/mpeg.`);
  if (isRemote(audio)) return { src: audio, bytes: audioBytes ?? 0, type, format: audioFormat(type) };
  if (!existsSync(onDisk(audio))) throw problem(episode, `its audio file, public${audio}, doesn't exist.`);
  return { src: href(audio), bytes: statSync(onDisk(audio)).size, type, format: audioFormat(type) };
}

/** A paragraph of a transcript, and when the next one starts. */
export type Line = Turn & { to: number };

/** The episode's transcript as paragraphs, or an empty list without one. */
export function transcriptOf(episode: Episode): Line[] {
  const { transcript, chapters, guests, duration } = episode.data;
  if (!transcript) return [];
  if (!existsSync(onDisk(transcript))) throw problem(episode, `its transcript, public${transcript}, doesn't exist.`);
  const people = [...site.hosts, ...guests].map(({ name }) => name);
  const lines = turns(parseVtt(readFileSync(onDisk(transcript), 'utf8'), people), chapters);
  if (!lines.length) throw problem(episode, `its transcript, public${transcript}, has no lines this theme can read. It should be a WebVTT file.`);
  return lines.map((line, i) => ({ ...line, to: lines[i + 1]?.at ?? duration }));
}

/** An episode's date in the site's style. It says the year when asked to, or when that isn't the year of the build. */
export function dateOf(episode: Episode, { short, year }: { short?: boolean; year?: boolean } = {}): string {
  const { pubDate } = episode.data;
  return dateText(pubDate, { locale: site.locale, dayFirst: site.dayFirst, short, year: year || pubDate.getUTCFullYear() !== new Date().getUTCFullYear() });
}

/** The parts of the home page that exist, by id, so nothing links to one that doesn't. */
export async function homeParts(): Promise<Set<string>> {
  const [latest, ...earlier] = await getEpisodes();
  return new Set([latest && 'latest', earlier.length && 'episodes', latest?.data.transcript && 'transcripts', site.follow.length && 'follow', site.hosts.length && 'hosts'].filter((id) => typeof id === 'string'));
}
