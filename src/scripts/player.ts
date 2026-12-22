/**
 * Runs the player, on the home page and on an episode's page.
 *
 * The browser's own <audio> element does the work and is the only record of
 * what's playing: buttons, tracks and lines change it, and the page is drawn
 * again from its events.
 *
 * A link to `#t=0:40` starts there. That goes for the tracks, the transcript's
 * times, links you write in show notes, and links people share.
 */
import { clock, fromHash } from '../lib/clock.ts';
import { current } from '../lib/record.ts';

/** How far the arrow keys move, in seconds. */
const STEP = 5;
/** How long it can be silent before it says "Loading", in milliseconds. */
const PATIENCE = 1000;

const root = document.querySelector<HTMLElement>('[data-player]');
if (root) run(root);

function run(root: HTMLElement) {
  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

  const audio = root.querySelector('audio')!;
  const seek = root.querySelector<HTMLInputElement>('.seek')!;
  const side = root.querySelector('[data-side]')!;
  const pieces = all('.bands [data-from]');
  const tracks = all('.track');
  const lines = all('.script .line');
  const starts = tracks.map((track) => ({ at: Number(track.dataset.at) }));
  // The player at the top has these, and so does the one beside the transcript.
  const buttons = all('.play');
  const statuses = all('.player__status');
  const [clocks, totals, names] = [all('[data-clock]'), all('[data-total]'), all('[data-now]')];

  /** The episode's own page, where links to a time lead. */
  const page = new URL(root.dataset.player!, location.href).pathname;
  const own = page === location.pathname;

  const state = document.body.classList;
  let length = Number(seek.max);
  let at = 0;
  let waiting: number | undefined;

  const write = (places: HTMLElement[], text: string) => {
    for (const place of places) if (place.textContent !== text) place.textContent = text;
  };
  /** Each of the two has its own words, because the one beside the transcript has less room. */
  const say = (message?: 'loading' | 'error') => {
    for (const status of statuses) write([status], message ? status.dataset[message]! : '');
  };
  /** Screen readers read this aloud, so it's only written when someone would want to know. */
  const tell = () => seek.setAttribute('aria-valuetext', `${clocks[0].textContent} of ${totals[0].textContent}`);

  function draw() {
    const playing = !audio.paused && !audio.error;
    const sounding = playing && !audio.seeking && audio.readyState > 2;
    state.toggle('is-playing', playing);
    state.toggle('is-sounding', sounding);
    for (const button of buttons) button.setAttribute('aria-label', button.dataset[playing ? 'pause' : 'play']!);
    if (sounding || !playing) {
      clearTimeout(waiting);
      waiting = undefined;
      say(audio.error ? 'error' : undefined);
    } else if (!waiting) {
      say();
      waiting = window.setTimeout(() => say('loading'), PATIENCE);
    }

    at = audio.currentTime;
    // A browser can land a hair before the time it was asked for.
    const near = at + 0.05;
    write(clocks, clock(near));
    seek.value = String(Math.floor(near));
    for (const piece of pieces) {
      const from = Number(piece.dataset.from);
      piece.style.setProperty('--fill', String(Math.min(1, Math.max(0, (at - from) / (Number(piece.dataset.to) - from)))));
    }

    const chapter = current(starts, near);
    tracks.forEach((track, i) => (i === chapter ? track.setAttribute('aria-current', 'true') : track.removeAttribute('aria-current')));
    write(names, tracks[chapter]?.firstElementChild!.textContent ?? '');
    side.textContent = tracks[chapter]?.closest('.side')!.querySelector('.side__name')?.textContent ?? side.textContent;

    if (at || playing) state.add('is-started');
    if (state.contains('is-started')) {
      for (const line of lines) line.classList.toggle('is-now', near >= Number(line.dataset.at) && near < Number(line.dataset.to));
    }
  }

  function go(time: number) {
    audio.currentTime = Math.min(length, Math.max(0, time));
    draw();
    tell();
  }

  function play() {
    if (audio.error) {
      const time = at;
      audio.load();
      audio.currentTime = time;
    }
    // A failure shows up as an "error" event, and a pause before it starts isn't one.
    audio.play().catch(() => {});
  }

  for (const event of ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'timeupdate', 'error']) audio.addEventListener(event, draw);
  audio.addEventListener('pause', tell);
  audio.addEventListener('durationchange', () => {
    if (!Number.isFinite(audio.duration)) return;
    length = audio.duration;
    seek.max = String(Math.round(length));
    write(totals, clock(Math.round(length)));
    draw();
  });

  for (const button of buttons) button.addEventListener('click', () => (state.contains('is-playing') ? audio.pause() : play()));
  for (const jump of all('[data-jump]')) jump.addEventListener('click', () => go(audio.currentTime + Number(jump.dataset.jump)));
  seek.addEventListener('focus', tell);
  seek.addEventListener('input', () => go(Number(seek.value)));
  seek.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -STEP, ArrowDown: -STEP, ArrowRight: STEP, ArrowUp: STEP }[event.key];
    if (!step) return;
    event.preventDefault();
    go(audio.currentTime + step);
  });

  // Without scripts these lead to the audio file. With them, they can be copied and shared.
  for (const mark of [...tracks, ...lines]) {
    const link = mark.closest('a') ?? mark.querySelector('a')!;
    link.href = `${page}#t=${clock(Number(mark.dataset.at))}`;
  }

  const selected = () => {
    const words = getSelection()!;
    return words.isCollapsed ? '' : `${words.anchorOffset} ${words}`;
  };
  let before = '';
  document.addEventListener('mousedown', () => (before = selected()));

  document.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element;
    const link = target.closest('a');
    const mark = target.closest<HTMLElement>('[data-at]');
    // Someone selecting words in the transcript isn't asking to hear them. Words that were selected before the click don't count.
    if (mark && !link && selected() && selected() !== before) return;
    const time = mark ? Number(mark.dataset.at) : link?.origin === location.origin && link.pathname === page ? fromHash(link.hash) : undefined;
    if (time === undefined) return;
    event.preventDefault();
    // The second click of a double click.
    if (event.detail > 1) return;
    if (mark?.classList.contains('is-now') && state.contains('is-playing')) return audio.pause();
    if (own) history.replaceState(null, '', `#t=${clock(time)}`);
    go(time);
    play();
  });

  function cue() {
    const time = own ? fromHash(location.hash) : undefined;
    if (time !== undefined) go(time);
    return time;
  }
  addEventListener('hashchange', () => cue() !== undefined && play());
  if (cue() === undefined) draw();
  // The designed player takes over from the browser's own.
  state.add('has-player');
}
