/**
 * Demo audio for Longplay. DEMO ONLY.
 *
 * Synthesizes one harbor sound per episode and encodes it as an MP3. Lengths
 * and chapter times come from the episodes' frontmatter, so the files always
 * fit them. The scene changes with each chapter, and a ship's bell strikes the
 * chapter's number at its start, so a jump can be heard.
 *
 * This is the only part of the theme that needs ffmpeg. You never have to run
 * it: put your own recordings in public/audio/ or on an audio host.
 *   npm run audio
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { seconds } from '../src/lib/clock.ts';

const RATE = 44100;
const TAU = Math.PI * 2;
const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

// ── Building blocks ──────────────────────────────────────────────────────

/** Random numbers that come out the same on every run. */
function dice(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const lowpass = (cutoff) => {
  const a = 1 - Math.exp((-TAU * cutoff) / RATE);
  let y = 0;
  return (x) => (y += a * (x - y));
};

const bandpass = (frequency, q) => {
  const w = (TAU * frequency) / RATE;
  const alpha = Math.sin(w) / (2 * q);
  const [b, a1, a2] = [alpha / (1 + alpha), (-2 * Math.cos(w)) / (1 + alpha), (1 - alpha) / (1 + alpha)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x) => {
    const y = b * (x - x2) - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  };
};

/** Steps through one value per chapter, sliding between them over about a fifth of a second. */
const perChapter = (scene, values) => {
  let now = values[0];
  let c = 0;
  return (i) => {
    while (c + 1 < scene.starts.length && i >= scene.starts[c + 1] * RATE) c++;
    return (now += (values[c % values.length] - now) * 0.0002);
  };
};

/** A slow, uneven rise and fall between 0 and 1, like a swell. */
const swell = (seconds, phase) => (i) => {
  const t = i / RATE / seconds;
  return 0.5 + 0.28 * Math.sin(TAU * t + phase) + 0.14 * Math.sin(TAU * t * 1.62 + phase * 2) + 0.08 * Math.sin(TAU * t * 2.7 + phase * 3);
};

/** Adds a short sound to the track: `sound(t)` for `length` seconds from `at`. */
function add(track, at, length, sound) {
  const from = Math.max(0, Math.round(at * RATE));
  const to = Math.min(track.length, from + Math.round(length * RATE));
  for (let i = from; i < to; i++) track[i] += sound((i - from) / RATE);
}

/** Calls `event(t, chapter)` at uneven times; `every(chapter)` is the average gap in seconds. */
function scatter(scene, random, every, event) {
  for (let c = 0; c < scene.starts.length; c++) {
    const end = scene.starts[c + 1] ?? scene.length;
    const gap = every(c);
    for (let t = scene.starts[c] + gap * random(); t < end; t += gap * (0.45 + 1.1 * random())) event(t, c);
  }
}

/** A struck bell: partials that aren't quite in tune, the high ones dying first. */
function bell(track, at, note, level, ring) {
  const partials = [[0.5, 0.5, 1.4], [1, 1, 1], [1.19, 0.55, 0.8], [1.51, 0.4, 0.6], [2, 0.5, 0.5], [2.67, 0.3, 0.3], [3.01, 0.22, 0.25], [4.17, 0.15, 0.15]];
  add(track, at, ring * 4, (t) => {
    let y = 0;
    for (const [ratio, amount, decay] of partials) y += amount * Math.sin(TAU * note * ratio * t) * Math.exp(-t / (ring * decay));
    return y * level * Math.min(1, t * 900);
  });
}

/** Open water: a low rush under a brighter wash that follows the swell. */
function water(track, scene, random, { levels, tone = 700, period = 6 }) {
  const level = perChapter(scene, levels);
  const [low, floor, wash, soft] = [lowpass(240), lowpass(90), bandpass(tone, 0.6), lowpass(2600)];
  const [slow, slower] = [swell(period, 1), swell(period * 1.7, 4)];
  for (let i = 0; i < track.length; i++) {
    const n = random() * 2 - 1;
    const deep = low(n);
    track[i] += level(i) * ((deep - floor(deep)) * 1.6 * (0.5 + 0.5 * slower(i)) + soft(wash(n)) * 1.5 * slow(i) ** 2);
  }
}

/** Air through a horn: a reed's harmonics, with a slow start and a sag at the end. */
function horn(track, at, length, note, level, bright = 1) {
  add(track, at, length + 0.7, (t) => {
    const loud = Math.min(1, t / 0.18) * (t > length ? Math.exp(-(t - length) * 9) : 1);
    const pitch = note * (1 - 0.02 * Math.exp(-t * 9)) * (t > length ? 1 - (t - length) * 0.12 : 1);
    let y = 0;
    for (let k = 1; k <= 9; k++) y += (Math.sin(TAU * pitch * k * t) + 0.6 * Math.sin(TAU * pitch * k * 1.004 * t)) / k ** (1.5 - 0.5 * bright);
    return y * loud * level;
  });
}

/** Sound coming back off the harbor walls. */
function echo(track, taps) {
  const dry = Float32Array.from(track);
  for (const [delay, amount, cutoff] of taps) {
    const dull = lowpass(cutoff);
    const offset = Math.round(delay * RATE);
    for (let i = offset; i < track.length; i++) track[i] += dull(dry[i - offset]) * amount;
  }
}

// ── The seven harbors ────────────────────────────────────────────────────
// Each fills `track` for a scene of { length, starts }, both in seconds.

const harbors = {
  /** A bell buoy: four clappers and a swell, with a new bell each chapter. */
  'repainting-buoys'(track, scene, random) {
    water(track, scene, random, { levels: [0.5, 0.65, 0.45, 0.6, 0.5, 0.7], tone: 620 });
    const notes = [392, 330, 440, 294, 370, 262];
    scatter(scene, random, (c) => [2.1, 1.7, 2.4, 1.6, 2.2, 1.4][c % 6], (t, c) => {
      bell(track, t, notes[c % 6] * (1 + 0.004 * random()), 0.06 + 0.07 * random(), 1.5);
      if (random() < 0.4) bell(track, t + 0.25 + 0.3 * random(), notes[c % 6] * 1.26, 0.03 + 0.03 * random(), 1.2);
    });
  },

  /** Fog signals: a different note and pattern each chapter, the last one electric. */
  'how-fog-signals-are-tuned'(track, scene, random) {
    const horns = new Float32Array(track.length);
    const patterns = [
      { note: 131, blasts: [2.2], cycle: 8 },
      { note: 110, blasts: [1.4, 1.4], cycle: 9 },
      { note: 165, blasts: [1.2, 1.2, 1.2], cycle: 10 },
      { note: 123, blasts: [5], cycle: 30 },
      { note: 294, blasts: [1.6], cycle: 6, bright: 0.1 },
    ];
    scene.starts.forEach((start, c) => {
      const { note, blasts, cycle, bright } = patterns[c % patterns.length];
      const end = scene.starts[c + 1] ?? scene.length;
      for (let t = start + 0.9 + c * 0.35; t + 2 < end; t += cycle) {
        let at = t;
        for (const blast of blasts) {
          horn(horns, at, Math.min(blast, end - at - 0.6), note, 0.07, bright);
          at += blast + 0.7;
        }
      }
    });
    echo(horns, [[0.41, 0.3, 700], [0.97, 0.2, 500], [1.83, 0.12, 350]]);
    water(track, scene, random, { levels: [0.4, 0.5, 0.35, 0.45, 0.55], tone: 480, period: 8 });
    for (let i = 0; i < track.length; i++) track[i] += horns[i];
  },

  /** A pilot boat's engine: slow at the ladder, faster in the channel. */
  'a-harbor-pilots-job'(track, scene, random) {
    const rate = perChapter(scene, [7, 9.5, 5.5, 11.5, 6.5]);
    const [body, block, knock, rasp] = [bandpass(74, 2.2), bandpass(148, 2), bandpass(330, 3), lowpass(900)];
    let phase = 0;
    let beat = 0;
    let push = 0;
    for (let i = 0; i < track.length; i++) {
      phase += rate(i) / RATE;
      if (phase >= 1) {
        phase -= 1;
        beat = (beat + 1) % 4;
        push = [1, 0.82, 0.93, 0.78][beat] * (0.92 + 0.16 * random());
      }
      const puff = push * Math.exp(-phase * 9);
      const n = rasp(random() * 2 - 1);
      const x = puff * (0.6 + n * 1.6) - puff * 0.35;
      track[i] += body(x) * 1.6 + block(x) * 1.1 + knock(x) * 0.55 + n * puff * 0.05;
    }
    water(track, scene, random, { levels: [0.3, 0.55, 0.25, 0.7, 0.35], tone: 900, period: 4 });
  },

  /** Lock water: lapping, then the chamber filling, then lapping with a boat's lines. */
  'keeping-a-canal-lock'(track, scene, random) {
    water(track, scene, random, { levels: [0.22, 0.4, 0.22], tone: 520, period: 5 });
    const rush = perChapter(scene, [0, 0.85, 0.04]);
    const [main, spray] = [bandpass(850, 0.5), bandpass(2600, 0.8)];
    const wobble = swell(2.3, 2);
    for (let i = 0; i < track.length; i++) {
      const n = random() * 2 - 1;
      track[i] += rush(i) * (main(n) * 0.75 + spray(n) * 0.3) * (0.7 + 0.3 * wobble(i));
    }
    scatter(scene, random, (c) => [0.24, 0.1, 0.32][c % 3], (t) => {
      const [note, level, length] = [260 + 520 * random() ** 2, 0.03 + 0.07 * random() ** 2, 0.05 + 0.09 * random()];
      add(track, t, length * 5, (s) => Math.sin(TAU * note * (s + 1.8 * s * s)) * Math.exp(-s / length) * Math.min(1, s * 300) * level);
    });
    scatter(scene, random, (c) => [60, 60, 3.4][c % 3], (t) => creak(track, t, random, 0.09));
  },

  /** Rain on a wheelhouse roof, with wind that rises and drops. */
  'running-a-ferry-in-winter'(track, scene, random) {
    const heavy = [0.35, 0.8, 0.5, 1, 0.3, 0.65];
    const level = perChapter(scene, heavy);
    const [hiss, wind] = [bandpass(3200, 0.5), bandpass(260, 1.4)];
    const gust = swell(7, 0.5);
    for (let i = 0; i < track.length; i++) {
      const n = random() * 2 - 1;
      track[i] += level(i) * (hiss(n) * 0.16 + wind(n) * 0.9 * gust(i) ** 2);
    }
    scatter(scene, random, (c) => 0.014 / heavy[c % 6], (t) => {
      const [note, loud, length] = [700 + 2600 * random(), 0.008 + 0.06 * random() ** 4, 0.004 + 0.012 * random()];
      add(track, t, length * 6, (s) => Math.sin(TAU * note * s) * Math.exp(-s / length) * loud);
    });
    scatter(scene, random, (c) => 0.16 / heavy[c % 6], (t) => {
      const [note, loud] = [210 + 160 * random(), 0.02 + 0.05 * random() ** 2];
      add(track, t, 0.16, (s) => Math.sin(TAU * note * s) * Math.exp(-s / 0.03) * loud);
    });
  },

  /** Gulls over a sandbar, with waves breaking on it. */
  'surveying-a-sandbar'(track, scene, random) {
    const size = perChapter(scene, [0.5, 0.8, 0.45, 0.7]);
    const [surf, foam] = [bandpass(520, 0.5), bandpass(2400, 0.6)];
    const birds = new Float32Array(track.length);
    for (let i = 0; i < track.length; i++) {
      const wave = ((i / RATE) % 7.3) / 7.3;
      const shape = wave < 0.28 ? (wave / 0.28) ** 2 : Math.exp(-(wave - 0.28) * 4.2);
      const n = random() * 2 - 1;
      track[i] += size(i) * (surf(n) * (0.18 + 0.75 * shape) + foam(n) * (0.05 + 0.32 * shape));
    }
    scatter(scene, random, (c) => [3.4, 5.2, 2.6, 4][c % 4], (t, c) => {
      const [note, level] = [[980, 820, 1120, 900][c % 4] * (0.92 + 0.2 * random()), 0.035 + 0.055 * random()];
      const calls = 1 + Math.floor(random() * 5);
      for (let k = 0; k < calls; k++) {
        const length = (k === 0 ? 0.42 : 0.24) * (0.85 + 0.3 * random());
        let turn = 0;
        add(birds, t + k * 0.34, length, (s) => {
          const u = s / length;
          turn += (note * (0.78 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.25)) ** 0.8 - 0.22 * u)) / RATE;
          const voice = Math.sin(TAU * turn) + 0.55 * Math.sin(2 * TAU * turn) + 0.3 * Math.sin(3 * TAU * turn) + 0.12 * Math.sin(4 * TAU * turn);
          return voice * Math.sin(Math.PI * u) ** 0.7 * level * (1 - k * 0.09);
        });
      }
    });
    echo(birds, [[0.13, 0.3, 2200], [0.29, 0.2, 1600], [0.53, 0.12, 1200]]);
    for (let i = 0; i < track.length; i++) track[i] += birds[i];
  },

  /** Rope and rigging: lines creaking and halyards tapping a mast. */
  'making-rope-in-a-rope-walk'(track, scene, random) {
    water(track, scene, random, { levels: [0.2, 0.28, 0.18, 0.3, 0.22], tone: 420, period: 7 });
    const wind = bandpass(620, 2.5);
    const [gust, level] = [swell(9, 3), perChapter(scene, [0.3, 0.15, 0.4, 0.2, 0.35])];
    for (let i = 0; i < track.length; i++) track[i] += wind(random() * 2 - 1) * level(i) * gust(i) ** 2;
    scatter(scene, random, (c) => [2.2, 1.5, 2.8, 1.3, 2][c % 5], (t) => creak(track, t, random, 0.11));
    const tap = (at, note, loud) => add(track, at, 0.9, (s) => (Math.sin(TAU * note * s) * Math.exp(-s / 0.16) + 0.5 * Math.sin(TAU * note * 2.76 * s) * Math.exp(-s / 0.06)) * loud * Math.min(1, s * 2000));
    scene.starts.forEach((start, c) => {
      const [every, note] = [[0.92, 1.35, 0.7, 1.1, 0.82][c % 5], [1180, 990, 1390, 1080, 1250][c % 5]];
      for (let t = start + 1.6; t < (scene.starts[c + 1] ?? scene.length) - 0.4; t += every * (0.86 + 0.28 * random())) if (random() < 0.8) tap(t, note, 0.018 + 0.03 * random());
    });
  },
};

/** A line under load, slipping a little at a time. */
function creak(track, at, random, level) {
  const [length, low, high] = [0.35 + 0.9 * random(), 22 + 14 * random(), 48 + 40 * random()];
  const tones = [bandpass(310 + 120 * random(), 9), bandpass(840 + 260 * random(), 11), bandpass(1650 + 400 * random(), 12)];
  let turn = 0;
  add(track, at, length + 0.1, (t) => {
    const u = Math.min(1, t / length);
    turn += (low + (high - low) * Math.sin(Math.PI * u)) / RATE;
    const slip = turn >= 1 ? ((turn -= 1), t < length ? 0.6 + 0.8 * random() : 0) : 0;
    return (tones[0](slip) * 9 + tones[1](slip) * 6 + tones[2](slip) * 3) * Math.sin(Math.PI * u) ** 0.5 * level * 10;
  });
}

// ── From episodes to files ───────────────────────────────────────────────

mkdirSync(path('public/audio'), { recursive: true });
const folder = path('src/content/episodes');
const only = process.argv.slice(2);

for (const file of readdirSync(folder).filter((name) => name.endsWith('.md'))) {
  const slug = file.replace(/\.md$/, '');
  if (!harbors[slug] || (only.length && !only.includes(slug))) continue;
  const text = readFileSync(`${folder}/${file}`, 'utf8');
  const field = (name) => text.match(new RegExp(`^${name}: *"?([^"\\n]+)"?$`, 'm'))[1];
  const scene = { length: seconds(field('duration')), starts: [...text.matchAll(/\{ at: "([\d:]+)"/g)].map(([, at]) => seconds(at)) };

  const track = new Float32Array(scene.length * RATE);
  harbors[slug](track, scene, dice(Number(field('number')) * 7919));

  // Every file ends up about equally loud. Ears hear little of the lowest notes, so those count for less.
  let sum = 0;
  const [rumble, dull] = [lowpass(110), lowpass(1500)];
  for (const x of track) sum += (x - rumble(x) + 0.6 * (x - dull(x))) ** 2;
  const gain = 0.08 / Math.sqrt(sum / track.length);
  for (let i = 0; i < track.length; i++) track[i] *= gain;
  // The ship's bell comes after that, so it's the same in every file. Strikes go in pairs.
  scene.starts.forEach((start, c) => {
    for (let k = 0; k <= c; k++) bell(track, start + Math.floor(k / 2) * 1.05 + (k % 2) * 0.38, 1175, 0.11, 0.55);
  });
  // Peaks are rounded off below full scale, and the ends are faded so they don't click.
  for (let i = 0; i < track.length; i++) {
    const size = Math.abs(track[i]);
    if (size > 0.5) track[i] = Math.sign(track[i]) * (0.5 + 0.3 * Math.tanh((size - 0.5) / 0.3));
    track[i] *= Math.min(1, i / 200, (track.length - i) / (RATE * 1.2));
  }

  const out = path(`public${field('audio')}`);
  const run = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0',
    '-codec:a', 'libmp3lame', '-b:a', '64k', '-id3v2_version', '3',
    '-metadata', `title=${field('title')}`, '-metadata', `track=${field('number')}`, '-metadata', 'album=Ask the Ferryman', '-metadata', 'artist=Ask the Ferryman', out,
  ], { input: Buffer.from(track.buffer), maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(run.error?.code === 'ENOENT' ? 'This script needs ffmpeg: https://ffmpeg.org' : String(run.stderr));
  console.log(`${field('audio')}  ${field('duration')}`);
}
