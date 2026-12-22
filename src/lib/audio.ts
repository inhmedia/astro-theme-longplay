/** What an audio file's name says about it. */

const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/x-m4a',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
};

export const isRemote = (audio: string) => /^https?:\/\//i.test(audio);

/** The MIME type for a path or address, or undefined when its ending says nothing. */
export function audioType(audio: string): string | undefined {
  const { pathname } = new URL(audio, 'https://file.example');
  return TYPES[pathname.match(/\.(\w+)$/)?.[1].toLowerCase() ?? ''];
}

/** What to call the file in "Download MP3". */
export function audioFormat(type: string): string {
  if (type === 'audio/mpeg') return 'MP3';
  return Object.entries(TYPES).find(([, known]) => known === type)?.[0].toUpperCase() ?? 'audio';
}
