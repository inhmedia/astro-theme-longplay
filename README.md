# Longplay

A free Astro theme for podcasts. The latest episode is a record in its sleeve, and the bands on
the record are the episode's chapters, each as wide as the chapter is long. The site makes the
podcast feed itself, and each episode's page has its full transcript as text.

The background is wine red, with pink and gold sections. Headings are set in Caprasimo and text in
Hanken Grotesk.

The demo is **Ask the Ferryman**, a fictional interview show about jobs on the water. Replace it
with your own.

Made by [PixelRaider](https://pixelraider.com/themes/longplay/).

## Features

- A podcast feed at `/podcast.xml` with the tags Apple Podcasts asks for, plus the open `podcast:`
  tags for transcripts, chapters and people
- A player with a seek bar, back 15 and forward 30 seconds, and links that start at a time, such as
  `/episodes/repainting-buoys/#t=0:55`
- Transcripts from WebVTT files, with speaker names. Click a line to hear it from there, and click it
  again to pause. A play button stays beside the transcript while you read
- Chapters listed as tracks. Four or more are split into Side A and Side B
- A home page with the latest episode, the six before it, part of the transcript, where to follow
  the show, and the hosts
- An episode page with the player, show notes, guests, the full transcript, and the previous and
  next episodes
- An episode list, 20 to a page, and a page for the hosts. Lists show the season once a show has two
- SEO head on every page: title, description, canonical URL, Open Graph, Twitter card, and linked
  JSON-LD (WebSite, PodcastSeries, PodcastEpisode with its AudioObject, Person, WebPage,
  BreadcrumbList)
- Sitemap, `robots.txt`, `llms.txt` and a 404 page
- Fonts are self-hosted at build time through Astro's fonts API. Pages load nothing from other sites,
  apart from audio you host elsewhere
- One script, for the player, under 5 KB. Pages without a player have no script. The browser's own audio
  player shows until the script runs, and without JavaScript. Everything else stays on the page
- Works from 320 px wide, by keyboard, and with reduced motion, which keeps the record still

## Quick start

```sh
npm create astro@latest -- --template inhmedia/astro-theme-longplay
cd your-project
npm install
npm run dev
```

You need Node 22.23.4 or newer. `.nvmrc` pins Node 24.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server at `http://localhost:4321` |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves `dist/` locally |
| `npm run check` | Type-checks the project with `astro check` |
| `npm run art` | Draws the demo covers, show artwork, favicon and Open Graph image again |
| `npm run audio` | Makes the demo sound files again. Needs `ffmpeg` |

To start your own show:

1. Fill in `src/site.config.ts`.
2. Put your show artwork in `src/assets/`.
3. Delete the demo episodes in `src/content/episodes/`, along with `src/assets/covers/`,
   `public/audio/` and `public/transcripts/`.
4. Add your first episode.
5. Edit or delete the pages in `src/content/pages/`.

## Configuration

Every site-wide setting is in `src/site.config.ts`.

| Field | Used for |
| --- | --- |
| `title` | The show's name on the site and in podcast apps |
| `tagline` | The line under the name on the home page |
| `homeTitle` | Optional title tag for the home page. The show's name is used without it |
| `description` | The feed, and the meta description for pages that have none of their own |
| `url` | Production URL with no trailing slash. The feed, canonical URLs and the sitemap use it |
| `locale` | The show's language, e.g. `en-US`. Also sets how dates are written. The theme's own words, such as "Earlier episodes", are in English. For another language, change them in `src/components/`, `src/pages/` and `src/lib/` |
| `dayFirst` | `true` writes "17 December" in place of "December 17". It is for English. Remove it for other languages, which then get their usual order and marks, such as "17. Dezember" |
| `podcast` | What podcast apps need (see below) |
| `hosts` | Name, a one-line `bio`, and optionally `more` for the About page and a `url` |
| `follow` | Links to your show in each app. An empty list removes the section |
| `nav`, `footer` | Header and footer links |
| `transcripts` | The text beside the transcript on the home page |
| `playerNote` | A line under every player. The demo uses it to say that its audio has no speech. Remove it for none |
| `episodesPerPage` | Episodes on each page of `/episodes/` |
| `defaultImage` | The picture for shared links and its alt text: a file in `public/`, 1200×630, or a picture in `src/assets/`, which is cut to that size, or to that shape if it's smaller. A photo goes in `src/assets/` (see "Images") |
| `credit` | The footer theme credit (see below) |

When you change `url`, also update the `Sitemap:` line in `public/robots.txt`. If the show is already
published, a new `url` changes the `guid` of every episode, and podcast apps show them all again as new.
Before the change, copy each episode's `<guid>` from `/podcast.xml` into its `guid` field.

The `podcast` settings:

| Field | Used for |
| --- | --- |
| `artwork` | A file in `src/assets/`: a square JPG or PNG, 1400 to 3000 pixels, with no transparency. The build warns when it is missing or the wrong size |
| `category` | One of [Apple's categories](https://podcasters.apple.com/support/1691-apple-podcasts-categories), with an optional `sub` |
| `explicit` | Whether the show has explicit content. An episode can set its own |
| `type` | `episodic` for newest first, or `serial` for a show that is played from the first episode |
| `owner` | The name of the owner, and an optional `email`. The email is printed in the feed and nowhere else. Some directories send a code to it to check that the show is yours |
| `guid` | The show's `podcast:guid`, if it already has one |
| `moved` | `true` after you move a show here (see "Moving a show from another host") |

## Content model

### Episodes

One file per episode in `src/content/episodes/`. The file name becomes the address:
`repainting-buoys.md` is served at `/episodes/repainting-buoys/`. Use words in the name. A name that
is only a number would clash with the pages of the list, so the build stops with a message.

Renaming the file of a published episode changes its address and its `guid`, so podcast apps show it again
as a new episode. Before you rename it, copy its `<guid>` from `/podcast.xml` into its `guid` field.

```yaml
---
title: Repainting buoys                 # required
description: Every buoy in the bay…     # required; a sentence or two
pubDate: 2026-12-17                     # required
duration: "58:20"                       # required; or "1:12:04"
audio: /audio/48.mp3                    # required; a file in public/, or a full address
audioBytes: 28000000                    # required when audio is a full address
audioType: audio/mpeg                   # optional; only when the file's ending doesn't say
guid: abc-123                           # optional; see "Moving a show from another host"
number: 48                              # optional
season: 2                               # optional; shown in lists once there are two seasons
type: full                              # optional; full, trailer or bonus
explicit: false                         # optional; the show's setting is used without it
guests:                                 # optional
  - name: Ansel Pryce
    role: buoy technician               # optional
    url: https://ansel.example/         # optional
cover: ../../assets/covers/48.png       # optional; square. The show artwork is used without it
coverAlt: A striped buoy in the swell   # optional
chapters:                               # optional
  - { at: "0:00", title: Introduction }
  - { at: "4:10", title: The two-year schedule }
transcript: /transcripts/48.vtt         # optional; a WebVTT file in public/
heading: A different H1                 # optional; when the H1 should differ from the title
noindex: false                          # optional; see below
draft: false                            # optional; true shows it only in `npm run dev`
---

Show notes, in Markdown.
```

- Put quotes around times. The build stops at `duration: 58`, which could be minutes or seconds.
- Apple wants episode numbers of 1 or more, so `number: 0` shows on the site and is left out of the feed.
- A cover of 1400 pixels or more also goes in the feed. Podcast apps show your show artwork for
  episodes with a smaller one.
- To link to a moment from the show notes, write `[the red paint](#t=0:55)`.
- **noindex** keeps the page out of search engines, the sitemap and `llms.txt`. The episode stays on
  the site and in the feed.
- Dates are shown in UTC. If you add a time to `pubDate`, add the offset from UTC too, as in
  `2026-12-17T08:00:00-05:00`. Without it, the time can depend on the computer that builds the site. The
  day on the page can differ from the day where you live.
- Dates say the year when it isn't the year of the build.
- An episode with a future `pubDate` is published with the next build. Use `draft: true` to hold
  it back.

The build stops with a message naming the file when an episode has a missing field, an audio or
transcript file that isn't there, a chapter that starts after the end, or the same `guid` as another
episode. Two episodes with the same audio file are a warning, because a rerun can share it.

### Transcripts

A transcript is a WebVTT file (`.vtt`), which many transcription tools export. Put it in
`public/transcripts/` and name it in `transcript`. The feed links to the same file, for apps that show
transcripts. An `.srt` file stops the build. If your tool exports nothing else, `ffmpeg` converts it:

```sh
ffmpeg -i 48.srt 48.vtt
```

Speaker names are read from:

- voice tags, such as `<v Odile Marsh>`
- labels in brackets, such as `[Speaker 1]:`
- a name and a colon at the start of a line, such as `Odile Marsh:`. These count when two lines have the
  name of a host, a guest or `Speaker 1`, or when the first line has one of them, so a show with one voice
  needs the name only once. With other names, the first line needs a name, and at least two names have to
  come back. Anyone else is named if their name comes back or follows a `>>`

A file with no names, such as YouTube's automatic captions, is shown as paragraphs without them. In a file
with names, a `>>` that has no name after it is shown as "Another speaker". What someone says in a row
becomes one paragraph, and each chapter starts a new one. The full rules are at the top of
`src/lib/vtt.ts`.

### Pages

Standalone pages live in `src/content/pages/` and are served at `/<file-name>/`. They take `title`,
`heading`, `description` and `noindex`, plus two switches: `about: true` marks the page as an
AboutPage in structured data, and `hosts: true` adds where to follow the show and the hosts after the
text.

## Where to keep the audio

**In the site.** Put files in `public/audio/` and use the path, such as `/audio/48.mp3`. The build
measures the size for you. This suits short episodes and small shows. Cloudflare Pages refuses any file
over 25 MiB, which is about 54 minutes at 64 kbps, 36 minutes at 96 kbps or 27 minutes at 128 kbps. The
files are also in your Git repository, and it gets larger with each episode.

**Somewhere else.** Upload the file to object storage such as Cloudflare R2 or Amazon S3, or to a
podcast host, and use its full address:

```yaml
audio: https://audio.example.com/48.mp3
audioBytes: 55968441
```

`audioBytes` is the size of the file in bytes. Podcast apps need it, so the build stops without it.
Finder's Get Info window and the Properties window in Windows both show it, and so does this command:

```sh
curl -sIL https://audio.example.com/48.mp3 | grep -i content-length
```

"Download MP3" opens a file from another server in a new tab, because browsers save files straight away only
from the same site. To have it saved, set the header `Content-Disposition: attachment` on the file. It still
plays on the page.

Apple requires a server that answers byte-range requests, so that people can skip ahead. To check
yours, run this. The answer should be `206`:

```sh
curl -sL -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=0-1' https://audio.example.com/48.mp3
```

## Submitting the show

Build and deploy the site, then give `https://your-site.example/podcast.xml` to Apple Podcasts Connect,
Spotify for Creators and any other directory. Each one gives you a page for your show. Add those
addresses to `follow` in `src/site.config.ts`.

## Moving a show from another host

Podcast apps know an episode by its `guid`. If it changes, people get the episode a second time.

1. Open your old feed and make one file here for each `<item>`:

   | In the old feed | Here |
   | --- | --- |
   | `<guid>` | `guid`, copied exactly |
   | `<title>` | `title` |
   | `<description>` or `<content:encoded>` | The show notes, below the second `---`. Write a sentence or two of it in `description` |
   | `<enclosure url="…">` | `audio`, or the path of the file if you move the audio too |
   | `<enclosure length="…">` | `audioBytes`, unless the file is in `public/` |
   | `<itunes:duration>` | `duration`, as a clock time |
   | `<pubDate>` | `pubDate`, with quotes and with its offset, such as `"Thu, 17 Dec 2026 08:00:00 -0500"` |
   | `<itunes:season>` | `season` |
   | `<itunes:episode>` | `number` |
   | `<itunes:episodeType>` | `type` |
   | `<itunes:explicit>` | `explicit`, when it differs from the show's |
   | `<itunes:image>` | `cover`, for an episode with its own picture |

2. If the old feed has a `<podcast:guid>`, copy it to `podcast.guid` in `src/site.config.ts`.
3. Set `podcast.moved: true`. It adds the `itunes:new-feed-url` tag, which tells Apple Podcasts that this
   address is the new one.
4. Deploy, then compare `/podcast.xml` with the old feed. It should have the same episodes with the same
   ids.
5. Ask the old host to redirect its feed to your new address with a 301. Most have a setting for it.
6. Keep the redirect and `moved` for at least four weeks, which is what
   [Apple asks for](https://podcasters.apple.com/support/837-change-the-rss-feed-url). If your audio is
   still on the old host, keep that account until you have moved the files.

## Images

Covers and show artwork go through `astro:assets`, so pages get WebP in several sizes. The feed gets
JPGs.

Phones and cameras write the place and the camera into every photo. Copies made by `astro:assets`
don't have them, but Astro publishes everything in `public/` as it is. So keep photos in
`src/assets/`. The build stops for a picture in `public/`, or in a folder that a link in `public/`
points to, that has the place it was taken or the camera's make, model or serial number in it, and
says where to move it. It also stops for metadata it can't read: PNG raw profiles, and XMP that is
compressed, as sharp and libvips write it in a PNG. A copyright, the creator's name and the software
may stay. A smaller copy made with macOS's `sips` keeps the place, and so does a TIFF made with it.
A camera's raw file, such as `.NEF`, `.CR3`, `.ARW`, `.DNG` or `.HIF`, always stops the build: save
the photo as a JPEG in `src/assets/` instead, and do the same with a HEIC that has the place in it.
The build checks `public/` before it writes a page, names each file it stops for, and says which of
these it found.

Every folder in `public/` is checked, hidden ones too. A picture is known by its first bytes as well
as by its name, so the build also stops for exiftool's `_original` copies, a camera's `.THM`
thumbnails and a photo without an ending, and for an XMP sidecar (`.xmp`) with the place or the
camera in it: delete the sidecar, or save it again without that data. Sound, video, text, fonts,
PDFs and archives aren't read: the check goes by their ending.

An SVG is read too: its metadata follows the same rule, and so does each photo kept inside it, up to
16. A compressed SVG (`.svgz`, or an `.svg` whose bytes are compressed) stops the build, because the
build can't read what is in it: save it as a plain `.svg` file instead.

Astro puts an SVG from `src/` on the site as it is, in `dist/_astro/`, and a page or component of
your own can put a photo from `src/` or any other folder there as it is too, such as by printing an
imported photo's `src`. So the build also reads what it put in `dist/_astro/`. When a file there has
the place or the camera in it, the build stops, names the file it came from by its path and takes
the copies out of `dist/` again. For a file from `node_modules/`, a hidden folder or a folder
outside the site's folder, it names the copy. Vite writes a small file that a page or component of
your own imports with `?url` into the page as a `data:` address instead, so the build reads the
pages, stylesheets and scripts in `dist/`, stops for a picture there with the place or the camera in
it, and takes out the file it is in. To show such a photo, use Astro's `Image` component or
`getImage()`, which publish copies without that data.

The check looks only at the parts of a file that can hold metadata: in a JPEG, what comes before the
image data, for each picture in the file, such as a phone's gain map; in a PNG, every chunk but the
image data; in a TIFF, the fields its header points to. Other data after the end of a JPEG's image
isn't read.

The build doesn't check:

- The `.json` files Google Takeout puts beside each photo, which can have the place in them. Leave
  them out of `public/`.
- A PDF made from photos, an archive such as a `.zip`, and sound or video from a phone, which can
  all have the place in them.
- An endpoint of your own that writes a photo to a place in `dist/` other than `dist/_astro/`, such
  as `src/pages/photo.jpg.ts`.
- A photo you add to `public/` while `astro dev` runs. The dev server checks `public/` when it shows
  its first page and serves a photo added after that as it is, on your computer only. The next
  `astro build` stops for it.

`scripts/generate-art.mjs` draws the demo covers, the show artwork, the favicon and the default Open
Graph image. `scripts/generate-audio.mjs` makes the demo sounds. **Both are for the demo only.** The theme
never runs them, and you can delete them. Replace `src/assets/artwork.png`, `public/favicon.svg` and
`public/og-default.png` with your own.

## Customizing tokens

Every color, font, size and space is a token in `src/styles/tokens.css`. Colors are OKLCH:

```css
--color-wine: oklch(27% 0.085 14);
--color-gold: oklch(79% 0.145 74);
```

- The page is wine with pink text. The episode list and show notes are ink on pink, and the follow band
  is ink on gold. If you change one color of a pair, keep the pair at a contrast of 4.5:1 or more.
- To change fonts, edit the `fonts` entries in `astro.config.mjs` and point `--font-display` and
  `--font-body` at the new CSS variables. If the show's name wraps or looks small on the home page
  after that, change `--text-mast`.
- The fonts load the Latin characters only. For languages such as Polish, Czech or Turkish, add
  `'latin-ext'` to `subsets` for both fonts.

## Deployment

The build is fully static, so `dist/` runs on any static host. Set `url` in `src/site.config.ts` first,
because the feed, canonical URLs and the sitemap use it.

- Cloudflare Pages: build command `npm run build`, output directory `dist`. Set the `NODE_VERSION`
  environment variable to `24`.
- Netlify: build command `npm run build`, publish directory `dist`. Netlify reads `.nvmrc`.
- Vercel: choose the Astro framework preset. It builds to `dist` with no extra settings.

All three serve `dist/404.html` for missing pages.

**A site in a subfolder:** for an address like `https://example.com/podcast/`, add `base: '/podcast'` to
`astro.config.mjs`. Menus, the feed, the player, the sitemap and the links in your Markdown follow it.
Links you write as HTML tags don't, so include the folder in those. If the show is already published, moving
it into a subfolder changes the `guid` of every episode, and podcast apps show them all again as new. Before
the move, copy each episode's `<guid>` from `/podcast.xml` into its `guid` field.

## Removing the credit

Set `credit: false` in `src/site.config.ts` to remove the "Theme: Longplay by PixelRaider" footer link
completely.

## License

MIT © 2026 PixelRaider (Ian Howells). See [LICENSE](./LICENSE). Ask the Ferryman and everyone
in it are fictional.
