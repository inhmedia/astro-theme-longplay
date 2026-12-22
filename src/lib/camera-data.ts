/**
 * Which pictures in a folder have the place, the camera's make, model or serial
 * number, or metadata packed so that it can't be read, and what each stop says about
 * them. A copyright, the creator's name and the software may stay. The Hugo version has the same rules, in
 * layouts/_partials/photos/camera-data.html. Only the parts of a file that can hold
 * metadata are searched, so 40 photos of 12 MB take well under a second.
 */
import { closeSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Camera raw files, and HEIF from a camera (.hif). They always have the camera in them. */
const rawEndings = 'dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|orf|ori|rw2|raw|rwl|raf|pef|ptx|srw|x3f|3fr|fff|iiq|mos|mef|mrw|erf|kdc|dcr|k25|gpr|hif';
export const raw = new RegExp(`\\.(${rawEndings})$`, 'i');
/** The pictures the message says to move to src/assets/. Any other file is to be taken out of public/. */
export const movable = /\.(jpe?g|jpe|jfif|png|apng|webp|gif|tiff?|avif|jxl)$/i;
/** Files that are checked by their name. Any other file is checked when its first bytes are a picture's. */
export const pictures = /\.(jpe?g|jpe|jfif|png|apng|webp|gif|tiff?|heic|heif|avif|jxl|xmp|svgz?)$/i;
/** SVG drawings, which are read for their metadata and the pictures kept inside them. A compressed one (.svgz) can't be read. */
export const drawing = /\.svgz?$/i;
/** Audio, video, text, fonts, PDFs and archives. They aren't read: audio and video files are large, and a photo inside a PDF or an archive isn't looked for. */
export const notPictures = /\.(mp3|m4a|m4b|aac|ogg|oga|opus|wav|flac|aiff?|mp4|m4v|mov|webm|mkv|avi|html?|css|m?js|json|xml|txt|md|vtt|srt|csv|map|webmanifest|woff2?|ttf|otf|eot|pdf|zip|gz)$/i;

/** The first bytes of raw files that don't start like a TIFF: Canon CR3 and CRW, Fujifilm, Olympus, Panasonic, Sigma and Minolta. */
const rawStart = /^(?:[\s\S]{4}ftypcrx |II\x1a\0\0\0HEAPCCDR|FUJIFILMCCD-RAW|IIRO|IIRS|MMOR|IIU\0|FOVb|\0MRM)/;
/** The first bytes of JPEG, PNG, TIFF, WebP, HEIF and AVIF, GIF, and JPEG XL. */
const pictureStart = /^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|II\*\0|MM\0\*|RIFF[\s\S]{4}WEBP|[\s\S]{4}ftyp|GIF8|\xff\x0a|\0\0\0\x0cJXL )/;

/** What a file's first 16 bytes say it is: a raw file, another picture, or neither. */
export function startOf(head: Buffer): 'raw' | 'picture' | undefined {
  const text = head.toString('latin1', 0, 16);
  if (rawStart.test(text)) return 'raw';
  if (pictureStart.test(text)) return 'picture';
  return undefined;
}

const soi = Buffer.from([0xff, 0xd8, 0xff]);
/** Metadata packed so that it can't be read here: PNG raw profiles, compressed XMP, and JPEG XL's compressed boxes. */
const packed = ['Raw profile type', 'iTXtXML:com.adobe.xmp\0\x01', 'zTXtXML:com.adobe.xmp', 'brobExif', 'brobxml '];
/** In EXIF: Make, Model, BodySerialNumber, LensSerialNumber, CameraSerialNumber and the maker's own notes. */
const cameraTags = [0x010f, 0x0110, 0xa431, 0xa435, 0xc62f, 0x927c];
/** In XMP: the place, the camera and its serial numbers. */
const xmpFields = /(?:exif:GPS(?:Latitude|Longitude|Altitude|DestLatitude|DestLongitude|AreaInformation)|tiff:(?:Make|Model)|aux:(?:SerialNumber|LensSerialNumber)|exifEX:(?:BodySerialNumber|LensSerialNumber)|photoshop:(?:City|State|Country)|Iptc4xmpCore:(?:Location|CountryCode)|Iptc4xmpExt:Location(?:Created|Shown))[ \t\r\n=>/]/;
/** In IPTC: content location code and name, city, sublocation, state, country code and country. */
const iptcPlaces = [26, 27, 90, 92, 95, 100, 101];

/** Where the first scan of the JPEG that starts at `at` begins, or -1 when its parts don't read as a JPEG's. */
function jpegHead(bytes: Buffer, at: number): number {
  let p = at + 2;
  for (let i = 0; i < 1000 && p + 4 <= bytes.length; i++) {
    if (bytes[p] !== 0xff) return -1;
    const marker = bytes[p + 1];
    if (marker === 0xff) p += 1;
    else if (marker === 0xda || marker === 0xd9) return p;
    else if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) p += 2;
    else {
      const length = bytes[p + 2] * 256 + bytes[p + 3];
      if (length < 2) return -1;
      p += 2 + length;
    }
  }
  return -1;
}

/**
 * The parts of a file that can hold metadata, as [start, end] ranges, so that the
 * pixels aren't searched. In a JPEG, everything before the first scan, and the same
 * for each picture after it, such as a phone's gain map. In a PNG,
 * every chunk but the image data, before it or after it. In a TIFF, the XMP and
 * Photoshop fields its first directory points to; its EXIF is read from the header.
 * In other files, all of it. A file that doesn't read as its kind is searched whole.
 * `records` are the TIFF's own IPTC fields, which have no Photoshop mark.
 */
function regions(bytes: Buffer): { ranges: number[][]; records: number[][] } {
  const whole = { ranges: [[0, bytes.length]], records: [] };
  const at = (i: number, ...want: number[]) => want.every((byte, k) => bytes[i + k] === byte);
  if (at(0, 0xff, 0xd8, 0xff)) {
    const head = jpegHead(bytes, 0);
    if (head < 0) return whole;
    // FF D8 FF can't be in a scan, so after the first one each copy starts another picture: the first 100 are read.
    const starts: number[] = [];
    for (let q = bytes.indexOf(soi, head); q >= 0 && starts.length < 100; q = bytes.indexOf(soi, q + 3)) starts.push(q);
    const ranges = [[0, head]];
    starts.forEach((q, i) => {
      const end = jpegHead(bytes, q);
      ranges.push([q, end < 0 ? (starts[i + 1] ?? bytes.length) : end]);
    });
    return { ranges, records: [] };
  }
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    const ranges: number[][] = [];
    const add = (from: number, to: number) => {
      const last = ranges[ranges.length - 1];
      if (last && last[1] === from) last[1] = to;
      else ranges.push([from, to]);
    };
    let p = 8;
    for (let i = 0; i < 100000; i++) {
      if (p + 12 > bytes.length) {
        if (p < bytes.length) add(p, bytes.length);
        return { ranges, records: [] };
      }
      const end = p + 12 + bytes.readUInt32BE(p);
      if (end > bytes.length) {
        add(p, bytes.length);
        return { ranges, records: [] };
      }
      if (!at(p + 4, 0x49, 0x44, 0x41, 0x54)) add(p, end);
      if (at(p + 4, 0x49, 0x45, 0x4e, 0x44)) {
        if (end < bytes.length) add(end, bytes.length);
        return { ranges, records: [] };
      }
      p = end;
    }
    add(p, bytes.length);
    return { ranges, records: [] };
  }
  if (tiffHead(bytes, 0)) {
    const { data } = directory(bytes, 0, tiffNumber(bytes, 0)(4, 4));
    return { ranges: data.filter(([tag]) => tag !== 33723).map(([, from, to]) => [from, to]), records: data.filter(([tag]) => tag === 33723).map(([, from, to]) => [from, to]) };
  }
  return whole;
}

/**
 * Where a mark starts, for its first eight copies that lie whole inside the ranges.
 * Hugo's version goes through every copy in the file; this one searches only the ranges.
 */
function marks(bytes: Buffer, mark: string, ranges: number[][]): number[] {
  const found = new Set<number>();
  for (const [from, to] of ranges) {
    const part = bytes.subarray(from, to);
    for (let q = part.indexOf(mark, 0, 'latin1'); q >= 0; q = part.indexOf(mark, q + mark.length, 'latin1')) found.add(from + q);
  }
  return [...found].sort((a, b) => a - b).slice(0, 8);
}

const tiffNumber = (bytes: Buffer, t: number) => {
  const little = bytes[t] === 0x49;
  return (at: number, size: number) => {
    let n = 0;
    for (let i = 0; i < size; i++) n = n * 256 + bytes[t + at + (little ? size - 1 - i : i)];
    return n;
  };
};

/** Bytes in each kind of TIFF field. */
const typeSizes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

/**
 * One directory of the TIFF part that starts at `t`: the tags, where the Exif and GPS
 * directories are, and where the XMP (700), IPTC (33723) and Photoshop (34377) fields
 * keep their data, from the start of the file.
 */
function directory(bytes: Buffer, t: number, offset: number) {
  const number = tiffNumber(bytes, t);
  const tags: number[] = [];
  const data: number[][] = [];
  let exif = 0;
  let gps = 0;
  if (offset >= 8 && t + offset + 2 <= bytes.length) {
    for (let i = 0; i < Math.min(number(offset, 2), 1000); i++) {
      const field = offset + 2 + i * 12;
      if (t + field + 12 > bytes.length) break;
      const tag = number(field, 2);
      tags.push(tag);
      if (tag === 0x8769 && !exif) exif = number(field + 8, 4);
      if (tag === 0x8825 && !gps) gps = number(field + 8, 4);
      if (tag === 700 || tag === 33723 || tag === 34377) {
        const size = (typeSizes[number(field + 2, 2)] ?? 0) * number(field + 4, 4);
        const from = t + (size <= 4 ? field + 8 : number(field + 8, 4));
        if (from < bytes.length) data.push([tag, from, Math.min(bytes.length, from + size)]);
      }
    }
  }
  return { tags, exif, gps, data };
}

/**
 * Whether the TIFF part that starts at `t` names the camera or the place: one of
 * cameraTags in the first directory or the Exif one, or any field but the version in
 * the GPS one. Offsets count from `t`, so a directory at the end of the file is read too.
 */
function tiffHasCamera(bytes: Buffer, t: number): boolean {
  const first = directory(bytes, t, tiffNumber(bytes, t)(4, 4));
  if ([...first.tags, ...directory(bytes, t, first.exif).tags].some((tag) => cameraTags.includes(tag))) return true;
  return directory(bytes, t, first.gps).tags.some((tag) => tag !== 0);
}

const tiffHead = (bytes: Buffer, t: number) =>
  t + 8 <= bytes.length && ((bytes[t] === 0x49 && bytes[t + 1] === 0x49 && bytes[t + 2] === 0x2a && bytes[t + 3] === 0) || (bytes[t] === 0x4d && bytes[t + 1] === 0x4d && bytes[t + 2] === 0 && bytes[t + 3] === 0x2a));

/** Whether IPTC fields from `at` to `end` say where: 0x1C, 2, a number and a length in 2 bytes, then the text. */
function iptcPlace(bytes: Buffer, at: number, end: number): boolean {
  for (let i = 0; i < 1000 && at + 5 <= end && bytes[at] === 0x1c; i++) {
    if (bytes[at + 1] === 2 && iptcPlaces.includes(bytes[at + 2])) return true;
    at += 5 + bytes[at + 3] * 256 + bytes[at + 4];
  }
  return false;
}

/**
 * What a file has that it mustn't take to the built site: "camera" for the place or
 * the camera's make, model or serial number, "packed" for metadata packed so that it
 * can't be read, "inside" or "unreadable" for a picture an SVG keeps inside it, and
 * "raw" for a camera's raw file.
 */
export type Found = 'camera' | 'packed' | 'inside' | 'unreadable' | 'raw';

/** What a picture's file has, as Found says, or undefined for none of it. */
export function cameraDataIn(name: string, bytes: Buffer): Found | undefined {
  if (raw.test(name)) return 'camera';
  // A compressed drawing, by its ending or its first bytes.
  if (drawing.test(name) && (/\.svgz$/i.test(name) || (bytes[0] === 0x1f && bytes[1] === 0x8b))) return 'packed';
  const { ranges, records } = regions(bytes);
  if (packed.some((mark) => marks(bytes, mark, ranges).length)) return 'packed';
  // EXIF: after "Exif" in a JPEG, HEIC, AVIF or JPEG XL, after "eXIf" in a PNG and "EXIF" in a WebP, and a TIFF file itself.
  const starts = ['Exif', 'eXIf', 'EXIF'].flatMap((mark) => marks(bytes, mark, ranges).flatMap((at) => [at, at + 2, at + 4].map((t) => t + mark.length)));
  for (const t of [0, ...starts]) if (tiffHead(bytes, t) && tiffHasCamera(bytes, t)) return 'camera';
  // XMP is text, up to its end or the next XMP.
  const open = '<rdf:RDF';
  for (const start of marks(bytes, open, ranges)) {
    const at = start + open.length;
    let end = bytes.indexOf('</rdf:RDF>', at, 'latin1');
    if (end < 0) end = bytes.length;
    const next = bytes.subarray(at, end).indexOf(open, 0, 'latin1');
    if (xmpFields.test(bytes.toString('latin1', at, next < 0 ? end : at + next))) return 'camera';
  }
  // IPTC, in the part Photoshop names 8BIM 0404: a name padded to an even length, then the size in 4 bytes. It ends there, or at the next such part.
  const mark = '8BIM\x04\x04';
  for (const found of marks(bytes, mark, ranges)) {
    const start = found + mark.length;
    if (start >= bytes.length) continue;
    let at = start + bytes[start] + 1;
    if ((at - start) % 2) at += 1;
    if (at + 4 > bytes.length) continue;
    let end = Math.min(bytes.length, at + 4 + bytes.readUInt32BE(at));
    const next = bytes.subarray(start, end).indexOf(mark, 0, 'latin1');
    if (next >= 0) end = start + next;
    if (at + 4 <= end && iptcPlace(bytes, at + 4, end)) return 'camera';
  }
  if (records.some(([from, to]) => iptcPlace(bytes, from, to))) return 'camera';
  return drawing.test(name) ? picturesInside(bytes) : undefined;
}

/** Whether a picture's file has the place, the camera's make, model or serial number, or metadata packed so that it can't be read. */
export function hasCameraData(name: string, bytes: Buffer): boolean {
  return cameraDataIn(name, bytes) !== undefined;
}

/** A picture an SVG keeps inside it as a data: address, with its type. A browser reads the type and "base64" in any case. */
const inside = /data:image\/([\w+.-]+)(?:;[\w.+=-]*)*;base64,([A-Za-z0-9+/=\t\n\f\r ]+)/gi;

/**
 * What the first 16 pictures inside an SVG have: "inside" when one has the place or
 * the camera in it, and "unreadable" when one can't be read or has metadata packed so
 * that it can't be. An SVG inside is read the same way.
 */
function picturesInside(bytes: Buffer): Found | undefined {
  for (const [, type, data64] of [...bytes.toString('latin1').matchAll(inside)].slice(0, 16)) {
    const data = data64.replace(/[\t\n\f\r ]/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4) return 'unreadable';
    const found = cameraDataIn(/^svg\+xml$/i.test(type) ? 'inside.svg' : '', Buffer.from(data, 'base64'));
    if (found === 'camera' || found === 'inside') return 'inside';
    if (found) return 'unreadable';
  }
  return undefined;
}

/** A file's first 16 bytes. */
function headOf(path: string): Buffer {
  const head = Buffer.alloc(16);
  const file = openSync(path, 'r');
  try {
    return head.subarray(0, readSync(file, head, 0, 16, 0));
  } finally {
    closeSync(file);
  }
}

/**
 * What a file in public/ has that it mustn't take to the built site. A picture is
 * known by its name or its first bytes, so exiftool's _original copies, a camera's
 * .THM thumbnails and files without an ending are checked too. An XMP sidecar is read
 * as XMP, and an SVG for its metadata and the pictures inside it.
 */
function cameraFile(name: string, path: string): Found | undefined {
  if (notPictures.test(name)) return undefined;
  if (raw.test(name)) return 'raw';
  if (/\.svgz$/i.test(name)) return 'packed';
  const start = startOf(headOf(path));
  if (start === 'raw') return 'raw';
  return start === 'picture' || pictures.test(name) ? cameraDataIn(name, readFileSync(path)) : undefined;
}

/**
 * The pictures in a folder, and in the folders in it, that have what Found says, as
 * paths from the folder. With `first`, only the first. Hidden folders are read, and a
 * link to a folder is followed, as Astro follows it, once.
 */
export function cameraFilesIn(root: string, first = false): { path: string; found: Found }[] {
  const seen = new Set<string>();
  const out: { path: string; found: Found }[] = [];
  const walk = (folder: string): void => {
    const real = realpathSync(folder);
    if (seen.has(real)) return;
    seen.add(real);
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (first && out.length) return;
      const path = join(folder, entry.name);
      const kind = entry.isSymbolicLink() ? statSync(path, { throwIfNoEntry: false }) : entry;
      if (kind?.isDirectory()) walk(path);
      else if (kind?.isFile()) {
        const found = cameraFile(entry.name, path);
        if (found) out.push({ path: relative(root, path).split('\\').join('/'), found });
      }
    }
  };
  walk(root);
  return out;
}

/** The first picture in a folder that cameraFilesIn finds, or undefined. */
export function cameraPictureIn(root: string): string | undefined {
  return cameraFilesIn(root, true)[0]?.path;
}

/**
 * The words for a stop: what kind of file it is, what the build found in it, and,
 * for a drawing or a sidecar, what to do (without its period). The Hugo version has
 * the same words, in layouts/_partials/photos/words.html.
 */
export function wordsFor(name: string, found: Found): { noun: string; what: string; fix: string } {
  const drawings: Record<string, [string, string]> = {
    camera: ['has the place or the camera in its metadata', 'Save it again without that data'],
    inside: ['holds a photo with the place or the camera in it', 'Save it again without that data'],
    unreadable: ["holds a picture that the build can't read", 'Save it again without that picture'],
    packed: ["is compressed, so the build can't read what is in it", 'Save it as a plain .svg file instead, without the place or the camera in it'],
  };
  const what = found === 'packed' ? "has metadata in it that the build can't read" : 'has camera or location data in it';
  if (drawing.test(name)) {
    const [said, fix] = drawings[found] ?? drawings.camera;
    return { noun: 'drawing', what: said, fix };
  }
  if (/\.xmp$/i.test(name)) return { noun: 'sidecar file', what: found === 'packed' ? what : 'has the place or the camera in it', fix: 'Delete it, or save it again without that data' };
  if (found === 'raw') return { noun: 'raw file from a camera', what: 'says which camera took it', fix: '' };
  return { noun: movable.test(name) ? 'picture' : 'file', what, fix: '' };
}

/** The stops for the pictures in public/, by the rules above, one for each file. */
export function publicStops(root: string): string[] {
  return cameraFilesIn(root).map(({ path, found }) => {
    const { noun, what, fix } = wordsFor(path, found);
    const start = `public/${path}: this ${noun} ${what}, and Astro publishes everything in public/ as it is.`;
    if (fix) return `${start} ${fix}.`;
    if (noun === 'picture') return `${start} Move it to src/assets/${path}, and Astro publishes copies of it without that data. In Markdown, name it by its path from the page, such as ../../assets/${path}.`;
    return `${start} Take it out of public/, and to show the photo, save it as a JPEG in src/assets/: Astro publishes copies of that without the data.`;
  });
}
