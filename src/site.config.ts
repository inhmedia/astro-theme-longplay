/**
 * Longplay: site settings.
 *
 * Everything about the show lives here: its name, what podcast apps need to
 * know, the hosts, where to follow it, and the links in the header and footer.
 * Episodes live in `src/content/episodes/`.
 */

export interface NavLink {
  label: string;
  /** A path in the site ("/about/") or a full address. */
  href: string;
}

/** Apple's top-level podcast categories. Other apps use the same list. */
export type Category =
  | 'Arts'
  | 'Business'
  | 'Comedy'
  | 'Education'
  | 'Fiction'
  | 'Government'
  | 'Health & Fitness'
  | 'History'
  | 'Kids & Family'
  | 'Leisure'
  | 'Music'
  | 'News'
  | 'Religion & Spirituality'
  | 'Science'
  | 'Society & Culture'
  | 'Sports'
  | 'Technology'
  | 'True Crime'
  | 'TV & Film';

export interface Host {
  name: string;
  /** A line about their work. Shown under "Your hosts". */
  bio: string;
  /** More about them, added after the line above on the About page. */
  more?: string;
  /** Their own site or profile. */
  url?: string;
}

export interface SiteConfig {
  /** The show's name. Fills the width of the home page, and is the title in podcast apps. */
  title: string;
  /** The line under the name on the home page. */
  tagline: string;
  /** The home page's title tag, 60 characters or fewer. The show's name is used without it. */
  homeTitle?: string;
  /** What the show is about. Used in the feed, and as the meta description for pages without their own. */
  description: string;
  /** Production URL, no trailing slash. When it changes, change `public/robots.txt` too. */
  url: string;
  /** The show's language, e.g. "en-US" or "de". Also sets the names of months. */
  locale: string;
  /** Write "17 December" instead of "December 17". Leave it out for the usual order in your language. */
  dayFirst?: boolean;

  /** What podcast apps need to know. */
  podcast: {
    /**
     * Show artwork: a file in `src/assets/`. A square JPG or PNG, 1400 to 3000
     * pixels, with no transparency. Also the cover of episodes without one.
     */
    artwork?: string;
    /** See https://podcasters.apple.com/support/1691-apple-podcasts-categories for the subcategories. */
    category: { name: Category; sub?: string };
    /** Whether the show has explicit language or content. An episode can set its own. */
    explicit: boolean;
    /** "episodic": newest first. "serial": apps play it from the first episode. */
    type: 'episodic' | 'serial';
    /** Who owns the show. The name is also in the footer. The email is optional, and only ever printed in the feed. */
    owner: { name: string; email?: string };
    /** The show's `podcast:guid`, if it already has one. */
    guid?: string;
    /** Set to true after moving a show here from another host, so Apple Podcasts keeps the new feed address. */
    moved?: boolean;
  };

  hosts: Host[];
  /** Where to follow the show. Use your show's own page in each app. */
  follow: NavLink[];
  /** The header links. A link to a part of the home page that isn't there is left out. */
  nav: NavLink[];
  /** The footer links. */
  footer: NavLink[];

  /** The text beside the transcript lines on the home page. */
  transcripts: string;
  /** A line under the player on every episode, such as who edits the show. None by default. */
  playerNote?: string;
  /** Episodes on each page of /episodes/. */
  episodesPerPage: number;
  /**
   * The picture for shared links, and its alt text: a file in `public/`, 1200×630,
   * or a picture in `src/assets/`, which is cut to that size. A photo goes in
   * `src/assets/`: the build stops for one in `public/` with camera or location data.
   */
  defaultImage: { src: string; alt: string };
  /** Footer credit: "Theme: Longplay by PixelRaider". Set to false to remove it. */
  credit: boolean;
}

export const site: SiteConfig = {
  title: 'Ask the Ferryman',
  tagline: 'Interviews with people who work on the water. New episodes every other Thursday.',
  homeTitle: 'Ask the Ferryman: a podcast about working on the water',
  description:
    'Interviews with people who work on the water, including harbor pilots, lock keepers and ferry captains. Hosted by Odile Marsh and Tam Reyes.',
  url: 'https://ferryman.example',
  locale: 'en-US',
  dayFirst: true,

  podcast: {
    artwork: 'artwork.png',
    category: { name: 'Society & Culture', sub: 'Documentary' },
    explicit: false,
    type: 'episodic',
    owner: { name: 'Ask the Ferryman' },
  },

  hosts: [
    {
      name: 'Odile Marsh',
      bio: 'Ran the Tuesday crossing for nine years.',
      more: 'Odile joined the island ferry as a deckhand, became mate, and then was captain until 2024. On the show, Odile books the guests and plans the interviews.',
    },
    {
      name: 'Tam Reyes',
      bio: 'Radio producer.',
      more: 'Tam made a weekly harbor program for local radio for twelve years. On the show, Tam edits the recordings and checks the transcripts.',
    },
  ],
  // The demo links to each app's front page. Replace these with your show's page in each one.
  follow: [
    { label: 'Apple Podcasts', href: 'https://podcasts.apple.com/' },
    { label: 'Spotify', href: 'https://open.spotify.com/' },
    { label: 'Pocket Casts', href: 'https://pocketcasts.com/' },
    { label: 'Overcast', href: 'https://overcast.fm/' },
    { label: 'RSS feed', href: '/podcast.xml' },
  ],
  nav: [
    { label: 'Episodes', href: '/episodes/' },
    { label: 'Transcripts', href: '/#transcripts' },
    { label: 'Hosts', href: '/about/' },
    { label: 'Follow', href: '/#follow' },
  ],
  footer: [
    { label: 'Contact', href: '/contact/' },
    { label: 'Suggest a guest', href: '/suggest-a-guest/' },
    { label: 'Privacy', href: '/privacy/' },
  ],

  transcripts: 'Each episode has a full transcript with speaker names. Click a line to hear it from there.',
  playerNote: 'Demo audio: harbor sounds, no speech.',
  episodesPerPage: 20,
  defaultImage: {
    src: '/og-default.png',
    alt: 'Ask the Ferryman, beside a record in a sleeve with a striped buoy on it',
  },
  credit: true,
};
