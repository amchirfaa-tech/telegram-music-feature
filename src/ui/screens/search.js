// Search across playlists, artists, albums and songs in the library.

import { h } from '../../core/dom.js';
import { icon } from '../icons.js';
import { sel } from '../../domain/library.js';
import { searchMusic } from '../../domain/search.js';
import { trackRow, markPlaying } from '../components/track-row.js';
import { avatar, cover, iconButton, sectionHead, emptyState, cell, highlight } from '../components/common.js';
import { openTrackMenu, playlistMeta } from '../flows.js';
import { plural } from '../../core/format.js';
import { scope, fill } from './shared.js';

const SUGGESTIONS = ['Alicia', 'Night Drive', 'Party', 'Kairo', 'Golden Hour'];

export function searchScreen(app, { query = '' } = {}) {
  const { store, player } = app;
  const life = scope();
  let timer = 0;
  let songs = null;

  const input = h('input', {
    class: 'searchbar__input',
    type: 'search',
    placeholder: 'Songs, artists, albums, playlists',
    'aria-label': 'Search music',
    autocomplete: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
    value: query,
    oninput: () => {
      clearTimeout(timer);
      timer = setTimeout(run, 90);
    },
  });
  const clearBtn = iconButton(
    'close',
    'Clear search',
    () => {
      input.value = '';
      run();
      input.focus();
    },
    { className: 'searchbar__clear', size: 20 },
  );
  const header = h(
    'header',
    { class: 'searchbar' },
    iconButton('back', 'Back', () => app.router.pop(), { className: 'appbar__back' }),
    h('label', { class: 'searchbar__field' }, icon('search', 20), input),
    clearBtn,
  );
  const results = h('div', { class: 'screen__scroll search-results' });
  const status = h('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const el = h('section', { class: 'search' }, header, results, status);

  function run() {
    const q = input.value;
    clearBtn.hidden = !q;
    songs = null;
    if (!q.trim()) {
      status.textContent = '';
      fill(
        results,
        h(
          'div',
          { class: 'search-suggest' },
          h('p', { class: 'search-suggest__label' }, 'Try searching for'),
          h(
            'div',
            { class: 'chips' },
            SUGGESTIONS.map((sug) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'chip ripple',
                  onclick: () => {
                    input.value = sug;
                    run();
                  },
                },
                sug,
              ),
            ),
          ),
        ),
      );
      return;
    }
    const s = store.get();
    const r = searchMusic(s, q);
    status.textContent = r.total ? `${plural(r.total, 'result')}` : 'No results';
    if (!r.total) {
      fill(results, emptyState({ iconName: 'search', title: 'No results', text: `Nothing matches «${q.trim()}». Try a song, artist, album or playlist name.` }));
      return;
    }
    fill(
      results,
      r.playlists.length
        ? [
            sectionHead('Playlists'),
            h(
              'ul',
              { class: 'list-card' },
              r.playlists.map((p) =>
                h('li', null, cell({ leading: cover(sel.playlistArt(p), 48, { radius: 12 }), title: highlight(p.title, r.tokens), subtitle: playlistMeta(s, p), onClick: () => app.openPlaylist(p.id) })),
              ),
            ),
          ]
        : null,
      r.artists.length
        ? [
            sectionHead('Artists'),
            h(
              'ul',
              { class: 'list-card' },
              r.artists.map(({ artist, trackCount }) =>
                h(
                  'li',
                  null,
                  cell({
                    leading: avatar(null, 48, { art: sel.artistArt(s, artist.id) }),
                    title: highlight(artist.name, r.tokens),
                    subtitle: `Artist, ${plural(trackCount, 'song')}`,
                    onClick: () => app.router.push('artist', { id: artist.id }),
                  }),
                ),
              ),
            ),
          ]
        : null,
      r.albums.length
        ? [
            sectionHead('Albums'),
            h(
              'ul',
              { class: 'list-card' },
              r.albums.map((al) =>
                h(
                  'li',
                  null,
                  cell({
                    leading: cover(al.art, 48, { radius: 10 }),
                    title: highlight(al.title, r.tokens),
                    subtitle: `${s.artists[al.artistId]?.name || ''}, ${al.year}`,
                    onClick: () => app.router.push('album', { id: al.id }),
                  }),
                ),
              ),
            ),
          ]
        : null,
      r.tracks.length ? [sectionHead('Songs'), songList(r.tracks, r.tokens)] : null,
    );
  }

  function songList(tracks, tokens) {
    const ids = tracks.map((t) => t.id);
    const list = h(
      'ul',
      { class: 'track-list' },
      tracks.map((t) =>
        trackRow(app, t, {
          tokens,
          onPlay: () => {
            if (player.trackId === t.id) player.toggle();
            else player.playContext({ type: 'list', id: 'search', ids, title: 'Search results' }, t.id);
          },
          menu: true,
          onMenu: (anchor) => openTrackMenu(app, anchor, { trackId: t.id }),
        }),
      ),
    );
    songs = list;
    const p = store.get().player;
    markPlaying(list, p?.trackId, p?.playing);
    return list;
  }

  life.add(
    store.watch(
      (s) => `${s.player?.trackId}:${s.player?.playing}`,
      () => {
        const p = store.get().player;
        if (songs) markPlaying(songs, p?.trackId, p?.playing);
      },
    ),
    store.watch((s) => s.libraryIds, run),
    store.watch((s) => s.playlists, run),
  );

  run();

  return {
    el,
    chrome: { nav: false, mini: true },
    onShow() {
      setTimeout(() => input.focus({ preventScroll: true }), 340);
    },
    destroy() {
      clearTimeout(timer);
      life.dispose();
    },
  };
}
