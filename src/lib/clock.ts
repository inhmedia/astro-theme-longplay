/** Clock times, as typed in an episode's frontmatter and printed on the page. */

const pad = (n: number) => String(n).padStart(2, '0');

/** "2:14" → 134, "1:12:04" → 4324. Throws on anything else. */
export function seconds(text: string): number {
  const match = text.trim().match(/^(?:(\d+):([0-5]\d)|(\d+)):([0-5]\d)$/);
  if (!match) {
    throw new Error(`"${text}" isn't a clock time. Write minutes and seconds, such as 2:14, or hours too, such as 1:12:04.`);
  }
  const [h, m, only, s] = match.slice(1).map((part) => Number(part ?? 0));
  return h * 3600 + (m + only) * 60 + s;
}

/** 134 → "2:14", 4324 → "1:12:04". */
export function clock(seconds: number): string {
  const s = Math.floor(seconds);
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Minutes only, for a column of lengths: "81 min". Under a minute, seconds. */
export function minutes(seconds: number): string {
  const s = Math.round(seconds);
  return s < 60 ? `${s} sec` : `${Math.round(s / 60)} min`;
}

/** The way you'd say it: "1 hr 12 min", "58 min", "45 sec". */
export function spoken(seconds: number): string {
  const total = Math.round(Math.round(seconds) / 60);
  if (total < 60) return minutes(seconds);
  return [`${Math.floor(total / 60)} hr`, total % 60 && `${total % 60} min`].filter(Boolean).join(' ');
}

/** An ISO 8601 duration for structured data and <time>: "PT2M14S". */
export function period(seconds: number): string {
  const s = Math.floor(seconds);
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s % 60 || !s ? `${s % 60}S` : ''}`;
}

/** The time in "#t=0:40" or "#t=40", or undefined for any other hash. */
export function fromHash(hash: string): number | undefined {
  const time = hash.match(/^#t=(\d[\d:.]*)$/)?.[1];
  if (!time) return undefined;
  if (!time.includes(':')) return Number.isNaN(Number(time)) ? undefined : Number(time);
  try {
    return seconds(time);
  } catch {
    return undefined;
  }
}
