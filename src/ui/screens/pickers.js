// Import pickers.
//   source-chats  — pick a chat, group or channel that has music (or search
//                   songs across all of them).
//   track-picker  — a chat's Music section (like Shared Media › Music),
//                   Saved Messages, or your library; multi-select and add.

import { h } from '../../core/dom.js';
import { icon } from '../icons.js';
import { sel } from '../../domain/library.js';
import { trackRow } from '../components/track-row.js';
import { avatar, cover, appBar, button, emptyState, cell, highlight, sectionHead } from '../components/common.js';
import { toast } from '../components/toast.js';
import { plural, formatCount, formatTime, normalize } from '../../core/format.js';
import { tokenize, matchScore } from '../../domain/search.js';
import { scope, fill } from './shared.js';

function chatMeta(s, chat) {
  const songs = plural(sel.chatAudio(s, chat.id).length, 'song');
  if (chat.kind === 'channel') return `${songs}, ${formatCount(chat.subscribers || 0)} subscribers`;
  if (chat.kind === 'group') return `${songs}, ${chat.members ? `${formatCount(chat.members)} members` : plural(chat.memberIds?.length || 0, 'member')}`;
  return songs;
}

function backTo(app, origin) {
  if (origin && app.router.find((sc) => sc === origin)) app.router.popTo(origin);
  else app.router.pop();
}

// ---------------------------------------------------------------- chats list

export function sourceChatsScreen(app, { playlistId = null, origin = null } = {}) {
  const { store } = app;
  const life = scope();
  let query = '';
  const input = h('input', {
    class: 'searchbar__input',
    type: 'search',
    placeholder: 'Search chats and songs',
    'aria-label': 'Search chats and songs',
    autocomplete: 'off',
    oninput: (e) => {
      query = e.target.value;
      render();
    },
  });
  const body = h('div', { class: 'screen__scroll' });
  const playlist = playlistId ? store.get().playlists[playlistId] : null;
  const el = h(
    'section',
    { class: 'picker-screen' },
    appBar({ title: 'Choose a chat', subtitle: playlist ? `Adding to ${playlist.title}` : 'Adding to Music', onBack: () => app.router.pop() }),
    h('div', { class: 'picker-search' }, h('label', { class: 'search-field' }, icon('search', 20), input)),
    body,
  );

  function render() {
    const s = store.get();
    const chats = sel.musicChats(s).filter((c) => c.kind !== 'saved');
    const tokens = tokenize(query);
    const shownChats = tokens.length ? chats.filter((c) => matchScore(c.title, tokens)) : chats;

    // Songs across every chat's Music section.
    const songHits = [];
    if (tokens.length) {
      for (const chat of chats) {
        for (const m of sel.chatAudio(s, chat.id)) {
          const score = matchScore(`${m.audio.title} ${m.audio.performer || ''}`, tokens);
          if (score) songHits.push({ chat, m, score });
        }
      }
      songHits.sort((a, b) => b.score - a.score);
    }

    if (!shownChats.length && !songHits.length) {
      fill(body, emptyState({ iconName: 'search', title: 'No results', text: `No chats or songs match «${query.trim()}».` }));
      return;
    }
    fill(
      body,
      shownChats.length
        ? [
            tokens.length ? sectionHead('Chats') : h('p', { class: 'picker-caption' }, 'Chats, groups and channels with music you can add'),
            h(
              'ul',
              { class: 'list-card' },
              shownChats.map((chat) =>
                h(
                  'li',
                  null,
                  cell({
                    leading: avatar(chat, 46),
                    title: tokens.length ? highlight(chat.title, tokens) : chat.title,
                    subtitle: chatMeta(s, chat),
                    end: icon('back', 18, { className: 'cell__chevron' }),
                    onClick: () => app.router.push('track-picker', { source: chat.id, playlistId, origin }),
                  }),
                ),
              ),
            ),
          ]
        : null,
      songHits.length
        ? [
            sectionHead('Songs'),
            h(
              'ul',
              { class: 'list-card' },
              songHits.slice(0, 30).map(({ chat, m }) =>
                h(
                  'li',
                  null,
                  cell({
                    leading: cover(sel.messageArt(s, chat.id, m), 46, { radius: 10 }),
                    title: highlight(m.audio.title, tokens),
                    subtitle: `${m.audio.performer || 'Unknown artist'}, in ${chat.title}`,
                    onClick: () => app.router.push('track-picker', { source: chat.id, playlistId, origin, preselect: [m.id] }),
                  }),
                ),
              ),
            ),
          ]
        : null,
    );
  }

  render();
  life.add(store.watch((s) => s.libraryIds, render));
  return { el, chrome: { nav: false, mini: false }, destroy: life.dispose };
}

// ---------------------------------------------------------------- track picker

/**
 * params.source: 'library' | 'saved' | chat id
 * params.playlistId: add to this playlist (otherwise to Music)
 * params.preselect: message ids to select up front
 */
export function trackPickerScreen(app, { source, playlistId = null, origin = null, preselect = [] } = {}) {
  const { store, actions } = app;
  const life = scope();
  const s0 = store.get();
  const fromLibrary = source === 'library';
  const chat = fromLibrary ? null : s0.chats[source];
  const playlist = playlistId ? s0.playlists[playlistId] : null;
  const selected = new Set(preselect.map(String));
  let query = '';

  const input = h('input', {
    class: 'searchbar__input',
    type: 'search',
    placeholder: fromLibrary ? 'Search your Music' : `Search music in ${chat?.title || 'this chat'}`,
    'aria-label': 'Search songs',
    autocomplete: 'off',
    oninput: (e) => {
      query = e.target.value;
      render();
    },
  });
  const list = h('ul', { class: 'track-list track-list--select', 'aria-label': 'Songs', 'aria-multiselectable': 'true' });
  const body = h('div', { class: 'screen__scroll' }, list);
  const confirmBtn = button('Select songs', { className: 'btn--block', disabled: true, onClick: confirm });
  const selectAllBtn = h('button', { type: 'button', class: 'text-link appbar__text-action', onclick: toggleAll }, 'Select all');
  const title = fromLibrary ? 'Your Music' : chat?.kind === 'saved' ? 'Saved Messages' : chat?.title || 'Music';
  const subtitle = fromLibrary ? `Adding to ${playlist?.title}` : 'Music';
  const el = h(
    'section',
    { class: 'picker-screen' },
    appBar({ title, subtitle, onBack: () => app.router.pop(), actions: [selectAllBtn] }),
    h('div', { class: 'picker-search' }, h('label', { class: 'search-field' }, icon('search', 20), input)),
    body,
    h('div', { class: 'picker-footer' }, confirmBtn),
  );

  /** Rows: { id, track, artistName, art, badge, disabled } */
  function rows() {
    const s = store.get();
    const inPlaylist = new Set(playlistId ? (s.playlists[playlistId]?.items || []).map((i) => i.trackId) : []);
    if (fromLibrary) {
      return sel.libraryTracks(s).map((t) => ({
        id: t.id,
        track: t,
        search: `${t.title} ${s.artists[t.artistId]?.name || ''}`,
        badge: inPlaylist.has(t.id) ? 'In playlist' : null,
        disabled: inPlaylist.has(t.id),
      }));
    }
    return sel.chatAudio(s, source).map((m) => {
      const libId = sel.trackForMessage(s, source, m.id);
      const inList = libId && inPlaylist.has(libId);
      return {
        id: String(m.id),
        msgId: m.id,
        track: { id: `m${m.id}`, title: m.audio.title, duration: m.audio.duration },
        artistName: m.audio.performer || 'Unknown artist',
        art: sel.messageArt(s, source, m),
        search: `${m.audio.title} ${m.audio.performer || ''}`,
        badge: inList ? 'In playlist' : libId ? 'In Music' : null,
        disabled: playlistId ? Boolean(inList) : Boolean(libId),
      };
    });
  }

  function render() {
    const all = rows();
    const tokens = tokenize(query);
    const shown = tokens.length ? all.filter((r) => matchScore(r.search, tokens)) : all;
    for (const r of all) if (r.disabled) selected.delete(r.id);
    list.replaceChildren(
      ...shown.map((r) =>
        trackRow(app, r.track, {
          mode: 'select',
          key: r.id,
          artistName: r.artistName,
          art: r.art,
          tokens,
          subtitle: `${r.artistName ?? store.get().artists[r.track.artistId]?.name ?? 'Unknown artist'}, ${formatTime(r.track.duration)}`,
          selected: selected.has(r.id),
          disabled: r.disabled,
          badge: r.badge,
          onToggle: () => {
            if (selected.has(r.id)) selected.delete(r.id);
            else selected.add(r.id);
            render();
            list.querySelector(`[data-key="${CSS.escape(r.id)}"] .track-row__main`)?.focus({ preventScroll: true });
          },
        }),
      ),
    );
    body.querySelector('.empty')?.remove();
    if (!shown.length) {
      body.append(
        emptyState({
          iconName: tokens.length ? 'search' : 'music',
          title: tokens.length ? 'No results' : 'No music here yet',
          text: tokens.length ? `Nothing matches «${query.trim()}».` : 'Audio files shared in this chat will appear here.',
        }),
      );
    }
    const selectable = all.filter((r) => !r.disabled);
    selectAllBtn.textContent = selectable.length && selectable.every((r) => selected.has(r.id)) ? 'Deselect all' : 'Select all';
    selectAllBtn.disabled = !selectable.length;
    const n = selected.size;
    confirmBtn.disabled = n === 0;
    confirmBtn.querySelector('.btn__label').textContent = n ? `Add ${plural(n, 'song')}` : playlist ? `Select songs for ${playlist.title}` : 'Select songs to add';
  }

  function toggleAll() {
    const selectable = rows().filter((r) => !r.disabled);
    const allOn = selectable.every((r) => selected.has(r.id));
    selectable.forEach((r) => (allOn ? selected.delete(r.id) : selected.add(r.id)));
    render();
  }

  function confirm() {
    const ids = [...selected];
    if (!ids.length) return;
    const where = playlist ? playlist.title : 'Music';
    let count = ids.length;
    if (fromLibrary) {
      count = actions.addToPlaylist(playlistId, ids);
    } else {
      const res = actions.importFromChat(source, ids.map(Number), { playlistId });
      if (!playlistId) count = res.added.length;
      app.highlightTracks?.(res.trackIds);
    }
    backTo(app, origin);
    toast({
      iconName: 'check',
      title: count ? `Added to ${where}` : `Already in ${where}`,
      text: count ? `${plural(count, 'song')} from ${fromLibrary ? 'your Music' : title}` : 'Nothing new to add.',
      action: playlist && count && !app.router.find((sc) => sc.name === 'player' && sc.params.context?.id === playlistId) ? { label: 'Open', onClick: () => app.openPlaylist(playlistId) } : null,
    });
  }

  render();
  life.add(store.watch((s) => s.libraryIds, render));
  if (playlistId) life.add(store.watch((s) => s.playlists[playlistId]?.items, render));

  return { el, chrome: { nav: false, mini: false }, destroy: life.dispose };
}
