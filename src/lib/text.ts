/** Small pieces of text: dates, names, meta descriptions, and links and values for the feed. */

/**
 * A date without the time. Dates in frontmatter ("2026-12-17") are midnight
 * UTC, so they are written in UTC too. Otherwise a computer west of Greenwich
 * would print the day before.
 */
export function dateText(date: Date, { locale, dayFirst, short, year }: { locale: string; dayFirst?: boolean; short?: boolean; year?: boolean }): string {
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: short ? 'short' : 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
  if (!dayFirst) return format.format(date);
  const parts = Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
  return [parts.day, parts.month, parts.year].filter(Boolean).join(' ');
}

/** YYYY-MM-DD for <time datetime>. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Text short enough for a meta description: as it is up to 160 characters, else cut between words. */
export function summary(text: string, max = 160): string {
  const plain = text.replace(/\s+/g, ' ').trim();
  if ([...plain].length <= max) return plain;
  const cut = [...plain].slice(0, max - 4).join('');
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

/** The first paragraph of a Markdown text, without its marks. */
export function firstParagraph(body: string | undefined): string | undefined {
  const blocks = (body ?? '').replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '').split(/\n\s*\n/).map((block) => block.trim());
  const first = blocks.find((block) => block && !/^(import|export)\s/.test(block) && !/^[<#>|-]|^\*\s|^\d+\.\s|^!\[|^\[[^\]]+\]:/.test(block));
  return first
    ?.replace(/!\[[^\]]*\]\([^)]*\)|\[\^[^\]]+\]|<[^>]+>/g, '')
    .replace(/\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Escapes text for XML. */
export const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Attributes for an XML tag, leaving out the ones with no value. */
export const attributes = (values: Record<string, string | number | undefined>) =>
  Object.entries(values).map(([name, value]) => (value === undefined ? '' : ` ${name}="${escapeXml(String(value))}"`)).join('');

/** HTML with every link and picture address written out in full, for people reading it away from the site. */
export function absoluteLinks(html: string, page: string): string {
  const full = (address: string) => {
    const plain = address.replace(/&amp;/g, '&');
    return URL.canParse(plain, page) ? escapeXml(new URL(plain, page).toString()) : address;
  };
  // An address is in double or single quotes. It comes out in double quotes.
  const attribute = (change: (value: string) => string) => (_: string, start: string, double?: string, single?: string) => `${start}"${change(double ?? single ?? '').replace(/"/g, '&quot;')}"`;
  return html.replace(/<[a-z][^\s>]*(?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'))?)*\s*\/?>/gi, (tag) =>
    tag
      .replace(/(\s(?:href|src|poster)=)(?:"([^"]*)"|'([^']*)')/g, attribute(full))
      .replace(/(\ssrcset=)(?:"([^"]*)"|'([^']*)')/g, attribute((list) => list.split(/,\s+/).map((part) => part.replace(/^\S+/, full)).join(', '))),
  );
}
