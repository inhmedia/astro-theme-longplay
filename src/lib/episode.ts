/** The words around an episode, built from whatever its frontmatter has. */
import { joinNames } from './text.ts';

export interface Guest {
  name: string;
  role?: string;
  url?: string;
}

export interface EpisodeWords {
  title: string;
  type: 'full' | 'trailer' | 'bonus';
  number?: number;
  season?: number;
  guests: Guest[];
}

const names = (episode: EpisodeWords) => joinNames(episode.guests.map((guest) => guest.name));

/** "Episode 48", "Season 2, episode 4", "Trailer", or nothing for a full episode with no number. */
export function label({ type, number, season }: EpisodeWords): string | undefined {
  if (type === 'trailer') return 'Trailer';
  if (type === 'bonus') return 'Bonus episode';
  if (number === undefined) return undefined;
  return season === undefined ? `Episode ${number}` : `Season ${season}, episode ${number}`;
}

/** The season in a list, with the number if there is one: "Season 2, episode 4" or "Season 2". */
export function seasonLine(episode: EpisodeWords): string | undefined {
  if (episode.type === 'full' && episode.number !== undefined) return label(episode);
  return episode.season === undefined ? undefined : `Season ${episode.season}`;
}

/** "Episode 48, with Ansel Pryce. 17 December, 1 hr 12 min." */
export function byline(episode: EpisodeWords, rest: { date: string; length: string; explicit?: boolean }): string {
  const name = label(episode);
  const guests = names(episode);
  const who = name && guests ? `${name}, with ${guests}.` : name ? `${name}.` : guests && `With ${guests}.`;
  // A number stays on the same line as its unit.
  const length = rest.length.replace(/ /g, '\u00a0');
  return [who, `${rest.date}, ${length}.`, rest.explicit && 'Explicit.'].filter(Boolean).join(' ');
}

/** The line under a title in a list: the guest and their work. */
export function guestLine(episode: EpisodeWords): string | undefined {
  const [guest, ...others] = episode.guests;
  const who = guest && (others.length ? names(episode) : [guest.name, guest.role].filter(Boolean).join(', '));
  if (episode.type === 'full') return who;
  return [label(episode), who].filter(Boolean).join(' with ');
}

/** The episode as part of a sentence: "Play episode 48". */
export function spokenName(episode: EpisodeWords): string {
  const name = episode.type === 'full' && label(episode);
  return name ? name.charAt(0).toLowerCase() + name.slice(1) : `“${episode.title}”`;
}
