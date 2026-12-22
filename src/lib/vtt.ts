/**
 * WebVTT transcripts, as page text. The rules, for every tool's files:
 *
 * 1. A cue is its times and the lines under them, down to the first empty line.
 *    Tags are dropped. A line that holds only a space isn't empty, but a line
 *    between it and the next times is the next cue's number.
 * 2. Automatic captions have a time inside the text for every word, and scroll:
 *    a cue opens with the last line of the one before. If a cue of two lines or
 *    more does that, the file scrolls, and every line that repeats that way is
 *    dropped.
 * 3. A file names its speakers if one of these is true. In any other file nobody
 *    is named and every word stays.
 *    - It has a voice tag (<v Tam Reyes>) or a label in brackets ([Tam Reyes]: or
 *      [Speaker 1]).
 *    - Two lines or more start with "Name:" for a host, a guest or "Speaker 1".
 *    - The first line starts with "Name:", and at least two different names come
 *      back or one is a host, a guest or "Speaker 1". Music and sounds on a line
 *      of their own don't count as the first line.
 * 4. With voice tags, a colon is only a colon. Without them, "Name:" at the start
 *    of a line is a speaker if it's a host or guest (full, first or last name),
 *    "Speaker 1", or a name that comes back. After ">>" it always is, with voice
 *    tags too. A name is up to four words, the first and the last with a capital.
 *    Brackets with no colon need a host, a guest or "Speaker 1", so [laughs] stays
 *    in the text.
 * 5. A line with no name belongs to whoever was speaking. ">>" is someone new. With
 *    no name after it, that's "Another speaker" once the file has named someone.
 * 6. A paragraph ends when someone else speaks, when a chapter starts, at the
 *    first full stop after 600 characters, or at the first cue after 900.
 * 7. A cue belongs to the chapter that is on when the cue is half over.
 */

export interface Cue {
  start: number;
  end: number;
  speaker?: string;
  /** Someone else is speaking, and the file doesn't say who. */
  change?: true;
  text: string;
}

export interface Turn {
  at: number;
  speaker?: string;
  /** Someone else than in the turn before, also if both are "Another speaker". */
  change?: true;
  text: string;
  /** Its place in the list of chapters, or -1 before the first. */
  chapter: number;
}

const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})`;
const TIMING = new RegExp(String.raw`^\s*${TIME}\s+-->\s+${TIME}`);
const VOICE = /<v(?:\.[^\s>]*)?\s+([^>]+)>/g;
const WORD_TIME = new RegExp(`<${TIME}>`);
const TAG = new RegExp(`<(?:[/a-z][^>]*|${TIME})>`, 'gi');
const BRACKETS = /^\[([^\]]+)\](:?)\s*/;
const COLON = /^([^\s:]+(?: [^\s:]+){0,4}):(?:\s+|$)/;
const NAME = /^[\p{Lu}\p{Lo}]\S*(?:(?: \S+){0,2} [\p{Lu}\p{Lo}\p{N}]\S*)?$/u;
const NUMBERED = /^speaker(?:[ _-]?\d+|[ _-][a-z])$/;
/** "[Music]", "(laughs)", "*bell*", "♪ … ♪" or "♪", and nothing else. */
const SOUND = /^(?:[[(*♪].*[\])*♪]|♪)$/;
/** For someone the file doesn't name, after someone it does. */
const SOMEONE = 'Another speaker';
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

const toSeconds = ([h, m, s, ms]: (string | undefined)[]) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(`0.${ms}`);

/** Drops tags, decodes entities and evens out the spaces. */
const clean = (text: string) =>
  text
    .replace(TAG, '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (match, dec, hex, name) =>
      name ? (NAMED[name.toLowerCase()] ?? match) : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)),
    )
    .replace(/\s+/g, ' ')
    .trim();

/** "Tam Reyes (Host)" is Tam Reyes. */
const bare = (name: string) => name.replace(/ ?\([^)]*\)$/, '');

/** Every cue with words in it, in the order of the file. A cue with two speakers becomes two. */
export function parseVtt(source: string, people: string[] = []): Cue[] {
  const rows = source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const cues: { start: number; end: number; lines: string[] }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const times = rows[i].match(TIMING);
    if (!times) continue;
    const cue = { start: toSeconds(times.slice(1, 5)), end: toSeconds(times.slice(5, 9)), lines: [] as string[] };
    while (rows[i + 1] && !TIMING.test(rows[i + 1])) cue.lines.push(rows[++i]);
    // It ran into the next cue, past a line that holds a space.
    if (cue.lines.length > 2 && !cue.lines.at(-2)!.trim() && TIMING.test(rows[i + 1])) cue.lines.pop();
    cues.push(cue);
  }

  const text = cues.flatMap((cue) => cue.lines).join('\n');
  const voices = text.search(VOICE) >= 0;
  const timed = WORD_TIME.test(text);
  let shown = '';
  const repeats = new Set(
    cues.filter((cue) => {
      const lines = cue.lines.map(clean);
      const again = lines[0] && lines[0] === shown;
      shown = lines.filter(Boolean).at(-1) ?? shown;
      return again;
    }),
  );
  // Two people can both say "No.", so one line that repeats doesn't make a file scroll.
  const scrolls = timed && [...repeats].some((cue) => cue.lines.length > 1);
  for (const cue of cues) {
    // A voice tag reads as a label in brackets, on a line of its own.
    cue.lines = cue.lines
      .slice(scrolls && repeats.has(cue) ? 1 : 0)
      .flatMap((line) => line.replace(VOICE, '\n[$1]: ').split('\n'))
      .map(clean)
      .flatMap((line) => (timed ? line.replace(/ >>/g, '\n>>').split('\n') : line))
      .filter(Boolean);
  }

  const names = people.flatMap((person) => [person, person.split(' ')[0], person.split(' ').at(-1)]).map((name) => name?.toLowerCase());
  const known = (name: string) => names.includes(bare(name).toLowerCase()) || NUMBERED.test(bare(name).toLowerCase());
  const lines = cues.flatMap((cue) => cue.lines).map((line) => line.replace(/^>>+ ?/, ''));
  const inBrackets = (line: string) => {
    const [, name, colon] = line.match(BRACKETS) ?? [];
    return name && (colon || known(name)) ? name : undefined;
  };
  const beforeColon = (line: string, marked = false) => {
    const name = voices && !marked ? undefined : line.match(COLON)?.[1];
    return name && (known(name) || NAME.test(bare(name))) ? name : undefined;
  };
  const labels = lines.flatMap((line) => beforeColon(line) ?? []);
  const counts = new Map<string, number>();
  for (const name of labels) counts.set(name, (counts.get(name) ?? 0) + 1);
  const isSpeaker = (name: string) => known(name) || (counts.get(name) ?? 0) > 1;
  const opening = beforeColon(lines.find((line) => !SOUND.test(line)) ?? '');
  const labelled =
    lines.some(inBrackets) ||
    labels.filter(known).length > 1 ||
    (opening && (labels.some(known) || [...counts.keys()].filter(isSpeaker).length > 1));

  const out: Cue[] = [];
  // A name on a line of its own is for the words that come next.
  let next: Pick<Cue, 'speaker' | 'change'> = {};
  for (const { start, end, lines } of cues) {
    const first = out.length;
    for (const line of lines) {
      const said = line.replace(/^>>+ ?/, '');
      const marked = said !== line;
      const bracketed = inBrackets(said);
      const plain = beforeColon(said, marked);
      let words = said;
      if (bracketed) [next, words] = [{ speaker: bracketed }, said.replace(BRACKETS, '')];
      else if (plain && labelled && (marked || isSpeaker(plain))) [next, words] = [{ speaker: plain }, said.replace(COLON, '')];
      else if (marked) next = { change: true };
      if (!words) continue;
      if (out.length > first && !next.speaker && !next.change) out[out.length - 1].text += ` ${words}`;
      else out.push({ start, end, ...next, text: words });
      next = {};
    }
  }
  return out;
}

const LONG = 600;
const TOO_LONG = 900;

/** Cues joined into paragraphs. */
export function turns(cues: Cue[], chapters: { at: number }[] = []): Turn[] {
  const out: Turn[] = [];
  for (const { start, end, speaker, change, text } of cues) {
    const last = out.at(-1);
    const chapter = chapters.findLastIndex(({ at }) => (start + end) / 2 >= at);
    const same = last && !change && (!speaker || speaker === last.speaker) && chapter === last.chapter;
    const full = last && (last.text.length > TOO_LONG || (last.text.length > LONG && /[.!?…]["”’)]?$/.test(last.text)));
    if (same && !full) last.text += ` ${text}`;
    else if (change && out.some((turn) => turn.speaker)) out.push({ at: start, speaker: SOMEONE, change, text, chapter });
    else out.push({ at: start, speaker: speaker ?? (change ? undefined : last?.speaker), text, chapter });
  }
  return out;
}

/** The transcript under its chapter titles. A chapter with no lines of its own is left out. */
export function byChapter<T extends Turn>(turns: T[], chapters: { title: string }[]): { title?: string; turns: T[] }[] {
  return [{ title: undefined }, ...chapters]
    .map(({ title }, i) => ({ title, turns: turns.filter((turn) => turn.chapter === i - 1) }))
    .filter((part) => part.turns.length);
}

/** A few lines for the home page, from the start of the middle chapter. */
export function excerpt<T extends Turn>(turns: T[], chapters: unknown[], count: number): T[] {
  const first = turns.findIndex((turn) => turn.chapter >= Math.floor((chapters.length - 1) / 2));
  const start = Math.max(0, Math.min(first < 0 ? turns.length : first, turns.length - count));
  return turns.slice(start, start + count);
}
