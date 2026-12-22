import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { isRemote } from './lib/audio.ts';
import { seconds } from './lib/clock.ts';

/** "2:14" or "1:12:04", kept as seconds. Without quotes, 58 is a number: it could be minutes or seconds, so it's refused. */
const clockTime = z.union([z.string(), z.number()]).transform((value, ctx) => {
  try {
    if (typeof value === 'string') return seconds(value);
    ctx.addIssue({ code: 'custom', message: `${value} isn't a clock time. Put it in quotes, as minutes and seconds, such as "58:20".` });
  } catch (error) {
    ctx.addIssue({ code: 'custom', message: (error as Error).message });
  }
  return z.NEVER;
});

/** The path of a file in public/, such as "/audio/48.mp3". */
const file = (example: string, remote = false) => z.string().refine((path) => path.startsWith('/') || (remote && isRemote(path)), `Start the path with a slash, such as ${example}.`);

/** One file per episode: `src/content/episodes/<slug>.md`. The body is the show notes. MDX files are read only to say that they can't be used. */
const episodes = defineCollection({
  loader: glob({ base: './src/content/episodes', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z
      .object({
        /** The episode's name on the site and in podcast apps. */
        title: z.string(),
        /** Optional H1, when it should differ from the title tag. */
        heading: z.string().optional(),
        /** A sentence or two about the episode, for the page, search results and podcast apps. */
        description: z.string(),
        number: z.number().int().nonnegative().optional(),
        season: z.number().int().positive().optional(),
        pubDate: z.coerce.date(),
        /** How long it runs, as a clock time: "58:20" or "1:12:04". */
        duration: clockTime.refine((length) => length > 0, 'The duration is 0:00. Write how long the episode runs, such as "58:20".'),
        /** A file in public/ ("/audio/48.mp3") or a full address on an audio host. */
        audio: file('/audio/48.mp3', true),
        /** The file's size in bytes. Required for a full address, measured for a file in public/. */
        audioBytes: z.number().int().positive().optional(),
        /** The file's type, such as "audio/mpeg". Only needed when its name doesn't say. */
        audioType: z.string().optional(),
        /** The id podcast apps know this episode by. Set it when you move a show from another host. */
        guid: z.string().optional(),
        type: z.enum(['full', 'trailer', 'bonus']).default('full'),
        /** Overrides the show's setting. */
        explicit: z.boolean().optional(),
        guests: z.array(z.object({ name: z.string(), role: z.string().optional(), url: z.url().optional() })).default([]),
        /** A square image. The show artwork is used without one. */
        cover: image().optional(),
        coverAlt: z.string().optional(),
        chapters: z
          .array(z.object({ at: clockTime, title: z.string() }))
          .default([])
          .transform((chapters) => chapters.toSorted((a, b) => a.at - b.at)),
        /** A WebVTT file in public/, such as "/transcripts/48.vtt". */
        transcript: file('/transcripts/48.vtt')
          .refine((path) => /\.vtt$/i.test(path), 'The transcript has to be a WebVTT file, with a name that ends in .vtt. The README says how to convert an .srt file.')
          .optional(),
        /** Keeps the page out of search engines, the sitemap and llms.txt. It stays on the site and in the feed. */
        noindex: z.boolean().default(false),
        /** Shows only in `npm run dev`. */
        draft: z.boolean().default(false),
      })
      .superRefine((episode, ctx) => {
        if (episode.draft) return;
        if (isRemote(episode.audio) && !episode.audioBytes) {
          ctx.addIssue({ code: 'custom', path: ['audioBytes'], message: 'The audio is on another server, so add audioBytes, the size of the file in bytes. Podcast apps need it.' });
        }
        const late = episode.chapters.find((chapter) => chapter.at >= episode.duration);
        if (late) ctx.addIssue({ code: 'custom', path: ['chapters'], message: `The chapter "${late.title}" starts after the episode ends. Check its time and the duration.` });
      }),
});

/** Standalone pages such as About. */
const pages = defineCollection({
  loader: glob({ base: './src/content/pages', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    heading: z.string().optional(),
    description: z.string().optional(),
    /** Use AboutPage in structured data. */
    about: z.boolean().default(false),
    /** Show where to follow the show, and the hosts, after the text. */
    hosts: z.boolean().default(false),
    noindex: z.boolean().default(false),
  }),
});

export const collections = { episodes, pages };
