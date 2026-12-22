/** The show artwork, and the pictures podcast apps ask for. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { publicDir } from 'astro:config/server';
import sharp from 'sharp';
import { site } from '../site.config.ts';
import { absolute } from './urls.ts';

const files = import.meta.glob<ImageMetadata>('../assets/*.{jpg,jpeg,png}', { eager: true, import: 'default' });
const everywhere = import.meta.glob<ImageMetadata>('../assets/**/*.{jpg,jpeg,png,webp,gif,tif,tiff}', { eager: true, import: 'default' });

/** The file named in `podcast.artwork`, or undefined when the setting is empty. */
export function showArtwork(): ImageMetadata | undefined {
  const { artwork } = site.podcast;
  if (!artwork) return undefined;
  const file = files[`../assets/${artwork}`];
  if (!file) throw new Error(`The show artwork, src/assets/${artwork}, doesn't exist or isn't a JPG or PNG. Check podcast.artwork in src/site.config.ts.`);
  return file;
}

/** What's wrong with the show artwork for podcast apps, or undefined when it's fine. */
export function artworkProblem(): string | undefined {
  const art = showArtwork();
  if (!art) return 'The feed has no show artwork, and Apple Podcasts requires it. Set podcast.artwork in src/site.config.ts.';
  const { width, height } = art;
  if (width === height && width >= 1400 && width <= 3000) return undefined;
  return `The show artwork is ${width} × ${height} pixels. Podcast apps want a square between 1400 × 1400 and 3000 × 3000.`;
}

/** A JPG for a podcast app, at the picture's own size. */
export async function feedPicture(picture: ImageMetadata): Promise<string> {
  const size = Math.min(picture.width, picture.height, 3000);
  return (await getImage({ src: picture, width: size, height: size, fit: 'cover', format: 'jpg', quality: 90 })).src;
}

/** The size of the copy for shared links: 1200 by 630, or the largest of that shape a smaller picture has. */
export function shareSize(width: number, height: number): [number, number] {
  if (width >= 1200 && height >= 630) return [1200, 630];
  if (width * 630 > height * 1200) return [Math.max(1, Math.floor((height * 1200) / 630)), height];
  return [width, Math.max(1, Math.floor((width * 630) / 1200))];
}

/**
 * The picture for shared links, from `defaultImage`: its whole address and size. A
 * picture in src/assets/ is published as a copy of 1200 by 630, without the camera or
 * the place. A smaller one is cut to that shape at its own size, not enlarged. One in
 * public/ is published as it is, so originals.ts makes sure it has neither. Other
 * addresses are taken as they are.
 */
export async function sharePicture(origin: URL): Promise<{ url: string; width: number; height: number }> {
  const { src } = site.defaultImage;
  const name = src.replace(/^\//, '').replace(/[?#].*$/, '');
  const file = !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src) && everywhere[`../assets/${name}`];
  if (file) {
    const [width, height] = shareSize(file.width, file.height);
    const copy = await getImage({ src: file, width, height, fit: 'cover', format: 'jpg', quality: 82 });
    return { url: new URL(copy.src, origin).toString(), width, height };
  }
  const out = { url: absolute(src, origin), width: 1200, height: 630 };
  const onDisk = fileURLToPath(new URL(`./${encodeURI(name)}`, new URL(publicDir)));
  if (name && existsSync(onDisk)) {
    const { width, height } = await sharp(readFileSync(onDisk)).metadata().catch(() => ({ width: undefined, height: undefined }));
    if (width && height) Object.assign(out, { width, height });
  }
  return out;
}
