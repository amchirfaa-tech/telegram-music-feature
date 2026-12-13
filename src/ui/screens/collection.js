// Artist and album pages.

import { h } from '../../core/dom.js';
import { sel } from '../../domain/library.js';
import { trackRow, markPlaying } from '../components/track-row.js';
import { avatar, cover, button, sectionHead, appBar, emptyState } from '../components/common.js';
import { openTrackMenu } from '../flows.js';
import { plural, formatTotal, formatTime } from '../../core/format.js';
import { scope, revealTitleOnScroll } from './shared.js';

function collectionScreen(app, { ctx, title, hero, sections }) {
  const { store, player } = app;
  const life = scope();
  const lists = [];
  const scroller = h('div', { class: 'screen__scroll' });
  const bar = appBar({ title, onBack: () => app.router.pop(), className: 'appbar--overlay' });

  function songList(tracks, { numbered = false } = {}) {
    const list = h(
      'ul',
      { class: 'track-list' },
      tracks.map((t) =>
        trackRow(app, t, {
          subtitle: numbered ? `${t.no || ''}${t.no ? '. ' : ''}${formatTime(t.duration)}` : undefined,
          onPlay: () => {
            if (player.isPlayingContext(ctx) && player.trackId === t.id) player.toggle();
            else player.playContext(ctx, t.id);
          },
          menu: true,
          onMenu: (anchor) => openTrackMenu(app, anchor, { trackId: t.id }),
        }),
      ),
    );
    lists.push(list);
    return list;
  }

  function render() {
    lists.length = 0;
    scroller.replaceChildren(h('div', { class: 'page__inner' }, hero(), sections(songList)));
    mark();
  }

  function mark() {
    const p = store.get().player;
    const current = player.isPlayingContext(ctx) ? p?.trackId : null;
    for (const list of lists) markPlaying(list, current, p?.playing);
  }

  render();
  revealTitleOnScroll(scroller, bar, 190);
  life.add(
    store.watch((s) => s.libraryIds, render),
    store.watch((s) => `${s.player?.trackId}:${s.player?.playing}:${s.player?.context?.type}:${s.player?.context?.id}`, mark),
  );

  return {
    el: h('section', { class: 'collection' }, bar, scroller),
    chrome: { nav: false, mini: true },
    destroy: life.dispose,
  };
}

function heroActions(app, ctx, count) {
  return h(
    'div',
    { class: 'hero__actions' },
    button('Play', { icon: 'play', disabled: !count, onClick: () => app.player.playContext(ctx, null) }),
    button('Shuffle', { icon: 'shuffle', variant: 'tonal', disabled: !count, onClick: () => app.player.playContext(ctx, null, { shuffle: true }) }),
  );
}

export function artistScreen(app, { id }) {
  const { store } = app;
  const ctx = { type: 'artist', id };
  const artist = store.get().artists[id];
  return collectionScreen(app, {
    ctx,
    title: artist?.name || 'Artist',
    hero() {
      const s = store.get();
      const tracks = sel.artistTracks(s, id);
      const albums = sel.artistAlbums(s, id);
      return h(
        'div',
        { class: 'hero hero--artist' },
        avatar(null, 136, { art: sel.artistArt(s, id), className: 'hero__avatar' }),
        h('h1', { class: 'hero__title' }, artist?.name || 'Unknown artist'),
        h('p', { class: 'hero__meta' }, albums.length ? `${plural(tracks.length, 'song')}, ${plural(albums.length, 'album')}` : plural(tracks.length, 'song')),
        heroActions(app, ctx, tracks.length),
      );
    },
    sections(songList) {
      const s = store.get();
      const tracks = sel.artistTracks(s, id);
      const albums = sel.artistAlbums(s, id);
      return [
        albums.length
          ? [
              sectionHead('Albums'),
              h(
                'div',
                { class: 'shelf', role: 'list', 'aria-label': 'Albums' },
                albums.map((al) =>
                  h(
                    'button',
                    { type: 'button', class: 'pl-card ripple', role: 'listitem', onclick: () => app.router.push('album', { id: al.id }) },
                    h('span', { class: 'pl-card__art' }, cover(al.art, 140, { radius: 16 })),
                    h('span', { class: 'pl-card__title' }, al.title),
                    h('span', { class: 'pl-card__meta' }, `Album, ${al.year}`),
                  ),
                ),
              ),
            ]
          : null,
        sectionHead('Songs'),
        tracks.length ? songList(tracks) : emptyState({ title: 'No songs', text: 'Songs by this artist that you add will show up here.' }),
      ];
    },
  });
}

export function albumScreen(app, { id }) {
  const { store } = app;
  const ctx = { type: 'album', id };
  const album = store.get().albums[id];
  return collectionScreen(app, {
    ctx,
    title: album?.title || 'Album',
    hero() {
      const s = store.get();
      const tracks = sel.albumTracks(s, id);
      const artist = s.artists[album?.artistId];
      const total = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
      return h(
        'div',
        { class: 'hero hero--album' },
        cover(album?.art, 184, { radius: 22, className: 'hero__cover' }),
        h('h1', { class: 'hero__title' }, album?.title || 'Album'),
        h(
          'button',
          { type: 'button', class: 'hero__link', onclick: () => artist && app.router.push('artist', { id: artist.id }) },
          artist?.name || 'Unknown artist',
        ),
        h('p', { class: 'hero__meta' }, `Album, ${album?.year}, ${plural(tracks.length, 'song')}, ${formatTotal(total)}`),
        heroActions(app, ctx, tracks.length),
      );
    },
    sections(songList) {
      const tracks = sel.albumTracks(store.get(), id);
      return tracks.length ? songList(tracks, { numbered: true }) : emptyState({ title: 'No songs', text: 'None of this album is in your Music yet.' });
    },
  });
}
