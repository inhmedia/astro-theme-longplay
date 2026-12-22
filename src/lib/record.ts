/** An episode's chapters as a record: two sides, a bar, and rings. */

export interface Chapter {
  /** Where it starts, in seconds. */
  at: number;
  title: string;
}

export interface Span {
  from: number;
  to: number;
  /** Missing on the piece before a first chapter that starts late. */
  title?: string;
}

/** The chapter playing at a time, or -1 before the first one. */
export function current(chapters: { at: number }[], time: number): number {
  return chapters.findLastIndex((chapter) => chapter.at <= time);
}

/** One list for fewer than four chapters. Otherwise two, split where the running time is closest to half. */
export function sides(chapters: Chapter[], duration: number): Chapter[][] {
  if (chapters.length < 4) return chapters.length ? [chapters] : [];
  let turn = 1;
  const fromHalf = (i: number) => Math.abs(chapters[i].at - duration / 2);
  for (let i = 2; i < chapters.length; i++) if (fromHalf(i) < fromHalf(turn)) turn = i;
  return [chapters.slice(0, turn), chapters.slice(turn)];
}

/** The whole episode in pieces, one per chapter. */
export function spans(chapters: Chapter[], duration: number): Span[] {
  if (!chapters.length) return [{ from: 0, to: duration }];
  const pieces: Span[] = chapters.map(({ at, title }, i) => ({ from: at, to: chapters[i + 1]?.at ?? duration, title }));
  return chapters[0].at > 0 ? [{ from: 0, to: chapters[0].at }, ...pieces] : pieces;
}

// Radii on a disc 200 units wide: the first groove, the edge of the label, and the space between grooves.
const EDGE = 97;
const LABEL = 36;
const GROOVE = 1.15;

/**
 * The radius of every groove, from the edge in, one list per chapter. A chapter
 * takes up as much of the record as it does of the episode, and the grooves
 * nearest a change of chapter are left out so the bands show.
 */
export function bands(chapters: Chapter[], duration: number): number[][] {
  const pieces = spans(chapters, duration).map((span) => (span.from / duration) * (EDGE - LABEL));
  // With dozens of chapters a full gap would leave no grooves at all.
  const gap = Math.min(0.78, 15 / pieces.length);
  const out: number[][] = pieces.map(() => []);
  for (let i = 0; EDGE - i * GROOVE > LABEL; i++) {
    const depth = i * GROOVE;
    if (pieces.some((from) => from > 0 && Math.abs(from - depth) < gap)) continue;
    out[pieces.findLastIndex((from) => from <= depth)].push(EDGE - depth);
  }
  return out;
}
