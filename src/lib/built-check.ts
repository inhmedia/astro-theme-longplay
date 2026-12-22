/**
 * Two stops, by the rules in camera-data.ts. When the build starts, it stops for a
 * picture in public/ with the place or the camera in it, before Astro writes a page.
 * Astro puts an SVG from src/ on the site as it is, in dist/_astro/, so a drawing used
 * in Markdown takes its metadata and the pictures inside it with it, and a page of the
 * site's own can put a photo there as it is too. At the end of the build, this stops
 * for a file there with the place or the camera in it, and takes that file out again.
 * Vite writes a small file that a page imports with ?url into the page, a stylesheet or
 * a script as a data: address, so those are read too, and a file with such a picture in
 * it is taken out the same way. A page can import a file from any folder of the site, so
 * each stop names the file it came from wherever it is, not only in src/.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { cameraDataIn, cameraFilesIn, notPictures, publicStops, raw, startOf, wordsFor, type Found } from './camera-data';

/** What to do about a file Astro put on the site as it is, by what kind of file it is. */
const builtFix = (noun: string, fix: string) =>
  fix ||
  (noun === 'picture'
    ? "Show it with Astro's Image component or getImage(), which publish copies without that data"
    : "Save the photo as a JPEG in src/assets/ and show it with Astro's Image component or getImage(), which publish copies without that data");

/** The files of the built site that Vite writes small files from src/ into. */
const textFile = /\.(html?|css|m?js)$/i;
/** A data: address: its type, then the bytes in base64 or the text, as Vite writes them. */
const dataAddress = /data:([\w.+-]+\/[\w.+-]+)(?:;[\w.+=-]+)*?(?:;base64,([A-Za-z0-9+/=]+)|,([^"`\s<>]+))/gi;
/** The ending of a file of this type. */
const endingFor = (type: string) => {
  const sub = (type.split('/')[1] ?? '').toLowerCase();
  return ({ jpeg: 'jpg', 'svg+xml': 'svg', tiff: 'tif' } as Record<string, string>)[sub] ?? sub;
};
/** An SVG as Vite writes it into a data: address: no space between tags, ' for ", and one space for each run of them. */
const asVite = (text: string) => text.trim().replace(/>\s+</g, '><').replaceAll('"', "'").replace(/\s+/g, ' ');

/**
 * The files a page can import, in a folder and the folders in it: all but node_modules/,
 * hidden ones and those in `skip`, such as the built site and public/. A link to a file
 * counts as the file.
 */
function* filesIn(folder: string, skip: string[]): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const path = join(folder, entry.name);
    if (skip.includes(path)) continue;
    if (entry.isDirectory()) yield* filesIn(path, skip);
    else if (entry.isFile() || (entry.isSymbolicLink() && statSync(path, { throwIfNoEntry: false })?.isFile())) yield path;
  }
}

/** The pages, stylesheets and scripts in a folder and the folders in it. */
function* textFilesIn(folder: string): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* textFilesIn(path);
    else if (entry.isFile() && textFile.test(entry.name)) yield path;
  }
}

export function builtCheck(): AstroIntegration {
  let root = '';
  let assets = '_astro';
  let publicFolder = '';
  return {
    name: 'longplay:built-check',
    hooks: {
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
        assets = config.build.assets;
        publicFolder = fileURLToPath(config.publicDir);
      },
      'astro:build:start': () => {
        const stops = existsSync(publicFolder) ? publicStops(publicFolder) : [];
        if (stops.length) throw new Error(stops.join('\n'));
      },
      'astro:build:done': ({ dir }) => {
        const out = fileURLToPath(dir);
        const folder = join(out, assets);
        const where = (path: string) => relative(root, path).split('\\').join('/');
        // The file each copy came from: the one with its name and its bytes, in src/ or
        // another folder of the site.
        const files = [...filesIn(root, [out, publicFolder].map((path) => path.replace(/[\\/]+$/, '')))];
        const copies = new Map<string, { made: string[]; found: Found; named: string; source: boolean }>();
        // Astro can make more than one copy of a file, and each is taken out.
        for (const next of existsSync(folder) ? cameraFilesIn(folder) : []) {
          const name = next.path;
          const file = join(folder, name);
          const bytes = readFileSync(file);
          rmSync(file);
          // Astro names a copy after the file it came from, with a hash before the ending.
          const named = basename(name).replace(/\.[\w-]+(\.\w+)$/, '$1');
          const source = files.find((path) => basename(path) === named && readFileSync(path).equals(bytes));
          const from = source ? where(source) : named;
          copies.set(from, { made: [...(copies.get(from)?.made ?? []), where(file)], found: next.found, named, source: Boolean(source) });
        }
        const problems = [...copies].map(([from, { made, found, named, source }]) => {
          const { noun, what, fix } = wordsFor(named, found);
          const one = made.length === 1;
          return source
            ? `${from}: this ${noun} ${what}, and Astro put it on the site as it is. The build took its ${one ? 'copy' : 'copies'} out of ${where(out)}/ again: ${made.join(', ')}. ${builtFix(noun, fix)}, then build again.`
            : `${made.join(', ')}: this ${noun} ${what}. Astro copied ${named} to the site as it is, from node_modules/, a hidden folder or a folder outside the site's folder. The build took the ${one ? 'copy' : 'copies'} out of ${where(out)}/ again. ${builtFix(noun, fix)}, then build again.`;
        });
        // A small file Vite wrote into a page, a stylesheet or a script as a data: address,
        // or a picture a page of the site's own has as one. The files are looked up by their
        // size, and the SVGs by their text as Vite writes it, so each is read once.
        const bySize = new Map<number, string[]>();
        for (const path of files) {
          const size = statSync(path).size;
          bySize.set(size, [...(bySize.get(size) ?? []), path]);
        }
        let drawings: Map<string, string> | undefined;
        const drawingFor = (text: string) => {
          if (!drawings) {
            drawings = new Map();
            for (const path of files.filter((name) => /\.svg$/i.test(name))) {
              const key = asVite(readFileSync(path, 'utf8'));
              if (!drawings.has(key)) drawings.set(key, path);
            }
          }
          return drawings.get(asVite(text));
        };
        const written = new Map<string, { made: string[]; found: Found; named: string; source: boolean }>();
        for (const file of existsSync(out) ? textFilesIn(out) : []) {
          const text = readFileSync(file, 'utf8');
          if (!text.includes('data:')) continue;
          let found = false;
          for (const [, type = '', base64, plain] of text.matchAll(dataAddress)) {
            let decoded = plain ?? '';
            if (base64 === undefined) {
              try {
                decoded = decodeURIComponent(decoded);
              } catch {
                // Read as it is.
              }
            }
            const bytes = base64 === undefined ? Buffer.from(decoded, 'utf8') : Buffer.from(base64, 'base64');
            // The file it came from: the same bytes, or for an SVG the same text as Vite writes it.
            const source = base64 === undefined ? drawingFor(decoded) : (bySize.get(bytes.length) ?? []).find((path) => readFileSync(path).equals(bytes));
            if (!source && !/^image\//i.test(type)) continue;
            const named = source ? basename(source) : `picture.${endingFor(type)}`;
            if (notPictures.test(named)) continue;
            const has: Found | undefined = raw.test(named) || startOf(bytes.subarray(0, 16)) === 'raw' ? 'raw' : cameraDataIn(named, bytes);
            if (!has) continue;
            found = true;
            const from = source ? where(source) : where(file);
            const entry = written.get(from) ?? { made: [], found: has, named, source: Boolean(source) };
            if (!entry.made.includes(where(file))) entry.made.push(where(file));
            written.set(from, entry);
          }
          if (found) rmSync(file);
        }
        for (const [from, { made, found, named, source }] of written) {
          const { noun, what, fix } = wordsFor(named, found);
          problems.push(
            source
              ? `${from}: this ${noun} ${what}, and Vite wrote it as it is into ${made.join(', ')}, as a data: address. The build took ${made.length === 1 ? 'that file' : 'those files'} out of ${where(out)}/ again. ${builtFix(noun, fix)}, then build again.`
              : `${from}: this file has a ${noun} in it as a data: address, and the ${noun} ${what}. The build took the file out of ${where(out)}/ again. ${builtFix(noun, fix)}, then build again.`,
          );
        }
        if (problems.length) throw new Error(problems.join('\n'));
      },
    },
  };
}
