// Floating mini player above the bottom navigation. Playback never stops while
// you move between tabs; tapping it reopens the full player.

import { h } from '../../core/dom.js';
import { icon } from '../icons.js';
import { cover } from './common.js';
import { onFrame } from '../../core/ticker.js';
import { sel } from '../../domain/library.js';

export function createMiniPlayer(app) {
  const { store, player } = app;
  const art = h('span', { class: 'mini-player__art' });
  const title = h('span', { class: 'mini-player__title' });
  const sub = h('span', { class: 'mini-player__sub' });
  const playBtn = h('button', { type: 'button', class: 'icon-btn mini-player__btn ripple', 'aria-label': 'Play', onclick: () => player.toggle() }, icon('play', 26));
  const nextBtn = h('button', { type: 'button', class: 'icon-btn mini-player__btn ripple', 'aria-label': 'Next song', onclick: () => player.next() }, icon('next', 22));
  const bar = h('span', { class: 'mini-player__progress', 'aria-hidden': 'true' }, h('span'));
  const main = h(
    'button',
    { type: 'button', class: 'mini-player__main ripple', 'aria-label': 'Open player', onclick: () => app.openPlayer() },
    art,
    h('span', { class: 'mini-player__text' }, title, sub),
  );
  const el = h('div', { class: 'mini-player', role: 'region', 'aria-label': 'Now playing' }, main, playBtn, nextBtn, bar);

  let lastTrack = null;
  let stopFrame = null;

  function render() {
    const s = store.get();
    const p = s.player;
    const track = p?.trackId ? s.tracks[p.trackId] : null;
    el.classList.toggle('has-track', Boolean(track));
    if (!track) return;
    if (track.id !== lastTrack) {
      lastTrack = track.id;
      art.replaceChildren(cover(sel.trackArt(s, track), 40, { radius: 10 }));
      title.textContent = track.title;
    }
    const artist = s.artists[track.artistId]?.name || '';
    const ctx = p.context;
    const together = ctx?.type === 'playlist' && app.collab.inSession(ctx.id);
    sub.textContent = together ? `${artist}, listening together` : artist;
    playBtn.replaceChildren(icon(p.playing ? 'pause' : 'play', 26));
    playBtn.setAttribute('aria-label', p.playing ? 'Pause' : 'Play');
    if (p.playing && !stopFrame) {
      stopFrame = onFrame(() => {
        const d = player.duration;
        bar.firstChild.style.transform = `scaleX(${d ? player.position / d : 0})`;
      });
    } else if (!p.playing && stopFrame) {
      stopFrame();
      stopFrame = null;
    }
    const d = player.duration;
    bar.firstChild.style.transform = `scaleX(${d ? player.position / d : 0})`;
  }

  store.watch((s) => s.player, render);
  store.watch((s) => s.sessions, render);
  render();
  return { el, render };
}
