// Music tab (replaces the redundant Settings tab). Header with Search and Add,
// sub-tabs All | Playlists | Artists | Albums on a swipeable pager.

import { h, revealIn } from '../../core/dom.js';
import { icon } from '../icons.js';
import { sel } from '../../domain/library.js';
import { createTabs } from '../components/tabs.js';
import { trackRow, markPlaying } from '../components/track-row.js';
import { avatar, cover, iconButton, button, sectionHead, emptyState, cell } from '../components/common.js';
import { openAddMusic, openTrackMenu, playlistMeta, joinTogether } from '../flows.js';
import { plural, joinNames, firstName } from '../../core/format.js';
import { scope, avatarStack, liveDot, fill, textLink } from './shared.js';

const PAGES = ['all', 'playlists', 'artists', 'albums'];

export function musicScreen(app) {
  const { store, player, collab } = app;
  const life = scope();
  const songLists = new Map(); // page id → <ul> of songs (for now-playing marks)

  const header = h(
    'header',
    { class: 'tab-header' },
    h('h1', { class: 'tab-header__title' }, 'Music'),
    h(
      'div',
      { class: 'tab-header__actions' },
      iconButton('search', 'Search music', () => app.router.push('search')),
      button('Add', { icon: 'plus', variant: 'tonal', size: 'sm', ariaLabel: 'Add music', onClick: () => openAddMusic(app) }),
    ),
  );

  const tabs = createTabs({
    label: 'Music sections',
    initial: PAGES.includes(store.get().ui.musicTab) ? store.get().ui.musicTab : 'all',
    tabs: [
      { id: 'all', label: 'All', render: renderAll },
      { id: 'playlists', label: 'Playlists', render: renderPlaylists },
      { id: 'artists', label: 'Artists', render: renderArtists },
      { id: 'albums', label: 'Albums', render: renderAlbums },
    ],
    onChange: (id) => app.actions.setUi('musicTab', id),
  });

  const el = h('section', { class: 'music' }, header, h('div', { class: 'music__tabs' }, tabs.strip), tabs.pager);

  // ---------------------------------------------------------------- pages

  function renderAll(page) {
    const s = store.get();
    const playlists = sel.playlists(s);
    const artists = sel.artistsInLibrary(s);
    const tracks = sel.libraryTracks(s);
    fill(
      page,
      liveBanner(),
      sectionHead('Playlists', textLink('See all', () => tabs.select('playlists'), 'See all playlists')),
      h('div', { class: 'shelf', role: 'list', 'aria-label': 'Playlists' }, newPlaylistCard(), playlists.map(playlistCard)),
      artists.length
        ? [
            sectionHead('Artists', textLink('See all', () => tabs.select('artists'), 'See all artists')),
            h('div', { class: 'shelf shelf--artists', role: 'list', 'aria-label': 'Artists' }, artists.map(artistChip)),
          ]
        : null,
      sectionHead(
        'Songs',
        tracks.length ? button('Shuffle', { icon: 'shuffle', variant: 'text', size: 'sm', onClick: () => player.playContext({ type: 'library' }, null, { shuffle: true }) }) : null,
      ),
      tracks.length
        ? songList('all', tracks)
        : emptyState({
            title: 'No songs yet',
            text: 'Add music from chats, channels, Saved Messages or your phone.',
            action: button('Add music', { icon: 'plus', onClick: () => openAddMusic(app) }),
          }),
    );
  }

  function renderPlaylists(page) {
    const s = store.get();
    fill(
      page,
      h(
        'ul',
        { class: 'list-card', 'aria-label': 'Playlists' },
        h(
          'li',
          null,
          cell({
            leading: h('span', { class: 'new-tile', 'aria-hidden': 'true' }, icon('plus', 26)),
            title: 'New playlist',
            subtitle: 'Just for you, or shared with friends',
            className: 'cell--accent',
            onClick: () => app.router.push('create-playlist'),
          }),
        ),
        sel.playlists(s).map((p) => h('li', null, playlistRow(p))),
      ),
    );
  }

  function renderArtists(page) {
    const s = store.get();
    const artists = sel.artistsInLibrary(s);
    fill(
      page,
      artists.length
        ? h(
            'ul',
            { class: 'list-card', 'aria-label': 'Artists' },
            artists.map(({ artist, trackCount, albumCount }) =>
              h(
                'li',
                null,
                cell({
                  leading: avatar(null, 48, { art: sel.artistArt(s, artist.id) }),
                  title: artist.name,
                  subtitle: albumCount ? `${plural(trackCount, 'song')}, ${plural(albumCount, 'album')}` : plural(trackCount, 'song'),
                  onClick: () => app.router.push('artist', { id: artist.id }),
                }),
              ),
            ),
          )
        : emptyState({ iconName: 'person', title: 'No artists yet', text: 'Artists appear here as you add their songs.' }),
    );
  }

  function renderAlbums(page) {
    const s = store.get();
    const albums = sel.albumsInLibrary(s);
    fill(
      page,
      albums.length
        ? h(
            'div',
            { class: 'album-grid', role: 'list', 'aria-label': 'Albums' },
            albums.map((al) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'album-card ripple',
                  role: 'listitem',
                  onclick: () => app.router.push('album', { id: al.id }),
                  'aria-label': `${al.title} by ${s.artists[al.artistId]?.name}, ${al.year}`,
                },
                cover(al.art, 172, { radius: 16, className: 'album-card__cover' }),
                h('span', { class: 'album-card__title' }, al.title),
                h('span', { class: 'album-card__meta' }, `${s.artists[al.artistId]?.name || ''}, ${al.year}`),
              ),
            ),
          )
        : emptyState({ iconName: 'album', title: 'No albums yet', text: 'Albums appear here when songs carry album details.' }),
    );
  }

  // ---------------------------------------------------------------- pieces

  function songList(pageId, tracks) {
    const list = h('ul', { class: 'track-list', 'aria-label': 'Songs' });
    for (const t of tracks) {
      list.append(
        trackRow(app, t, {
          onPlay: () => playFromLibrary(t.id),
          menu: true,
          onMenu: (anchor) => openTrackMenu(app, anchor, { trackId: t.id }),
        }),
      );
    }
    songLists.set(pageId, list);
    const p = store.get().player;
    markPlaying(list, p?.trackId, p?.playing);
    return list;
  }

  function playFromLibrary(trackId) {
    if (player.context?.type === 'library' && player.trackId === trackId) {
      player.toggle();
      return;
    }
    player.playContext({ type: 'library' }, trackId);
  }

  function newPlaylistCard() {
    return h(
      'button',
      { type: 'button', class: 'pl-card pl-card--new ripple', role: 'listitem', onclick: () => app.router.push('create-playlist') },
      h('span', { class: 'pl-card__art pl-card__art--new', 'aria-hidden': 'true' }, icon('plus', 34)),
      h('span', { class: 'pl-card__title' }, 'New playlist'),
      h('span', { class: 'pl-card__meta' }, 'Solo or shared'),
    );
  }

  function playlistCard(p) {
    const s = store.get();
    const live = collab.liveListeners(p.id);
    const others = sel.members(s, p.id).filter((u) => u.id !== s.meId);
    return h(
      'button',
      {
        type: 'button',
        class: 'pl-card ripple',
        role: 'listitem',
        onclick: () => app.openPlaylist(p.id),
        'aria-label': `${p.title}, ${playlistMeta(s, p)}${live.length ? `, ${live.length} listening now` : ''}`,
      },
      h(
        'span',
        { class: 'pl-card__art' },
        cover(sel.playlistArt(p), 140, { radius: 18 }),
        live.length ? h('span', { class: 'live-pill' }, liveDot(), `${live.length} listening`) : null,
        others.length ? h('span', { class: 'pl-card__members' }, avatarStack(others, 22, 3)) : null,
      ),
      h('span', { class: 'pl-card__title' }, p.title),
      h('span', { class: 'pl-card__meta' }, playlistMeta(s, p)),
    );
  }

  function playlistRow(p) {
    const s = store.get();
    const live = collab.liveListeners(p.id).length;
    return cell({
      leading: cover(sel.playlistArt(p), 52, { radius: 12 }),
      title: p.title,
      subtitle: playlistMeta(s, p),
      end: live ? h('span', { class: 'live-pill live-pill--inline' }, liveDot(), `${live} listening`) : p.groupId ? h('span', { class: 'cell__icon', title: 'Has a group chat' }, icon('chat', 18)) : null,
      onClick: () => app.openPlaylist(p.id),
    });
  }

  function artistChip({ artist, trackCount }) {
    return h(
      'button',
      {
        type: 'button',
        class: 'artist-chip ripple',
        role: 'listitem',
        onclick: () => app.router.push('artist', { id: artist.id }),
        'aria-label': `${artist.name}, ${plural(trackCount, 'song')}`,
      },
      avatar(null, 76, { art: sel.artistArt(store.get(), artist.id) }),
      h('span', { class: 'artist-chip__name' }, artist.name),
    );
  }

  /** "Maya, Leo and Nora are listening" — the social entry point into Listening Together. */
  function liveBanner() {
    const s = store.get();
    const p = sel.playlists(s).find((x) => collab.liveListeners(x.id).length && !collab.inSession(x.id));
    if (!p) return null;
    const users = collab.liveListeners(p.id).map((id) => s.users[id]).filter(Boolean);
    const names = joinNames(users.map((u) => firstName(u.name)));
    return h(
      'div',
      { class: 'live-banner' },
      h(
        'button',
        { type: 'button', class: 'live-banner__main ripple', onclick: () => app.openPlaylist(p.id) },
        avatarStack(users, 34, 3),
        h(
          'span',
          { class: 'live-banner__text' },
          h('span', { class: 'live-banner__title' }, `${names} ${users.length === 1 ? 'is' : 'are'} listening`),
          h('span', { class: 'live-banner__sub' }, liveDot(), `${p.title}, live now`),
        ),
      ),
      button('Join', {
        size: 'sm',
        ariaLabel: `Join ${p.title} and listen together`,
        onClick: async () => {
          app.openPlaylist(p.id);
          await joinTogether(app, p.id);
        },
      }),
    );
  }

  // ---------------------------------------------------------------- updates

  const rerender = (ids = PAGES) => ids.forEach((id) => tabs.isRendered(id) && tabs.rerender(id));
  const bannerKey = (s) => sel.playlists(s).map((p) => `${p.id}:${collab.liveListeners(p.id).join(',')}:${collab.inSession(p.id)}`).join('|');

  life.add(
    store.watch((s) => s.playlists, () => rerender(['all', 'playlists'])),
    store.watch((s) => s.playlistOrder, () => rerender(['all', 'playlists'])),
    store.watch((s) => s.libraryIds, () => rerender()),
    store.watch(bannerKey, () => rerender(['all', 'playlists'])),
    store.watch(
      (s) => `${s.player?.trackId}:${s.player?.playing}`,
      () => {
        const p = store.get().player;
        for (const list of songLists.values()) if (list.isConnected) markPlaying(list, p?.trackId, p?.playing);
      },
    ),
    app.bus.on('highlight-tracks', (ids) => {
      if (app.router.top() !== screen) return;
      tabs.select('all');
      requestAnimationFrame(() => {
        const list = songLists.get('all');
        const rows = ids.map((id) => list?.querySelector(`[data-track-id="${CSS.escape(id)}"]`)).filter(Boolean);
        revealIn(tabs.page('all'), rows[0], { block: 'center' });
        rows.forEach((r) => r.classList.add('is-new'));
        setTimeout(() => rows.forEach((r) => r.classList.remove('is-new')), 2400);
      });
    }),
  );

  const screen = {
    el,
    chrome: { nav: true, mini: true },
    onReselect() {
      const page = tabs.page(tabs.active);
      if (page.scrollTop > 0) page.scrollTo({ top: 0, behavior: 'smooth' });
      else tabs.select('all');
    },
    destroy: life.dispose,
  };
  return screen;
}
