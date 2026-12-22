/**
 * Astro publishes everything in public/ as it is, so a photo there keeps the camera
 * and the place it was taken. The build stops for one, by the rules in
 * camera-data.ts. built-check.ts stops a build before Astro writes a page; this stops
 * `astro dev` when it shows one.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publicDir } from 'astro:config/server';
import { publicStops } from './camera-data';

let checked = false;
/** Stops for a picture in public/ with camera or location data in it. */
export function checkPublic(): void {
  if (checked) return;
  checked = true;
  const root = fileURLToPath(new URL(publicDir));
  const stops = existsSync(root) ? publicStops(root) : [];
  if (stops.length) throw new Error(stops.join('\n'));
}
