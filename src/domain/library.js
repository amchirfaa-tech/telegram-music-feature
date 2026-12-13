// Library domain: selectors (read) and actions (write) over the store.
// DOM-free so it doubles as the reference implementation of the data rules
// described in docs/ARCHITECTURE.md (dedupe, ordering, membership, linking).

import { ME } from './constants.js';
import { rankBetween, ranksAfter, compareRank, rankForMove } from './ordering.js';
import { uid } from '../core/random.js';
import { normalize, firstName } from '../core/format.js';

// ---------------------------------------------------------------- selectors

const sortedItemsCache = new WeakMap();

export function playlistItems(state, pid) {
  const playlist = state.playlists[pid];
  if (!playlist) return [];
  let sorted = sortedItemsCache.get(playlist.items);
  if (!sorted) {
    sorted = playlist.items.slice().sort(compareRank);
    sortedItemsCache.set(playlist.items, sorted);
  }
  return sorted;
}

export const sel = {
  me: (s) => s.users[s.meId || ME],
  user: (s, id) => s.users[id],
  track: (s, id) => s.tracks[id],
  artist: (s, id) => s.artists[id],
  album: (s, id) => s.albums[id],
  playlist: (s, id) => s.playlists[id],
  chat: (s, id) => s.chats[id],
  playlistItems,
  playlistTracks: (s, pid) => playlistItems(s, pid).map((i) => s.tracks[i.trackId]).filter(Boolean),
  playlistDuration: (s, pid) => playlistItems(s, pid).reduce((sum, i) => sum + (s.tracks[i.trackId]?.duration || 0), 0),
  playlists: (s) => s.playlistOrder.map((id) => s.playlists[id]).filter(Boolean),
  libraryTracks: (s) => s.libraryIds.map((id) => s.tracks[id]).filter(Boolean),
  isShared: (s, pid) => (s.playlists[pid]?.memberIds.length || 0) > 1,
  members: (s, pid) => (s.playlists[pid]?.memberIds || []).map((id) => s.users[id]).filter(Boolean),
  groupChat: (s, pid) => {
    const id = s.playlists[pid]?.groupId;
    return id ? s.chats[id] || null : null;
  },
  session: (s, pid) => s.sessions[pid] || null,
  canEdit: (s, pid) => {
    const p = s.playlists[pid];
    return Boolean(p && (p.ownerId === (s.meId || ME) || (p.membersCanEdit && p.memberIds.includes(s.meId || ME))));
  },

  artistsInLibrary(s) {
    const counts = new Map();
    for (const t of sel.libraryTracks(s)) {
      const entry = counts.get(t.artistId) || { tracks: 0, albums: new Set() };
      entry.tracks += 1;
      if (t.albumId) entry.albums.add(t.albumId);
      counts.set(t.artistId, entry);
    }
    return [...counts]
      .map(([id, c]) => ({ artist: s.artists[id], trackCount: c.tracks, albumCount: c.albums.size }))
      .filter((x) => x.artist)
      .sort((a, b) => a.artist.name.localeCompare(b.artist.name));
  },

  albumsInLibrary(s) {
    const ids = new Set(sel.libraryTracks(s).map((t) => t.albumId).filter(Boolean));
    return [...ids]
      .map((id) => s.albums[id])
      .filter(Boolean)
      .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
  },

  albumTracks(s, albumId) {
    const inLibrary = new Set(s.libraryIds);
    return Object.values(s.tracks)
      .filter((t) => t.albumId === albumId && inLibrary.has(t.id))
      .sort((a, b) => (a.no || 0) - (b.no || 0));
  },

  artistTracks(s, artistId) {
    return sel
      .libraryTracks(s)
      .filter((t) => t.artistId === artistId)
      .sort((a, b) => (s.albums[b.albumId]?.year || 0) - (s.albums[a.albumId]?.year || 0) || (a.albumId || '').localeCompare(b.albumId || '') || (a.no || 0) - (b.no || 0));
  },

  artistAlbums(s, artistId) {
    return sel.albumsInLibrary(s).filter((a) => a.artistId === artistId);
  },

  chatAudio: (s, chatId) => (s.messages[chatId] || []).filter((m) => m.kind === 'audio'),

  /** Library track imported from a given message (dedupe key = peer + message id). */
  trackForMessage(s, chatId, msgId) {
    for (const id of s.libraryIds) {
      const src = s.tracks[id]?.source;
      if (src && src.chatId === chatId && src.msgId === msgId) return id;
    }
    return null;
  },

  /** Any known track for a message, in the library or only played from the chat. */
  anyTrackForMessage(s, chatId, msgId) {
    for (const t of Object.values(s.tracks)) {
      const src = t.source;
      if (src && src.chatId === chatId && src.msgId === msgId) return t.id;
    }
    return null;
  },

  /** Cover art for an audio message: its library track's art, or one generated from the message. */
  messageArt(s, chatId, msg) {
    const id = sel.anyTrackForMessage(s, chatId, msg.id);
    if (id) return sel.trackArt(s, s.tracks[id]);
    const seed = `${chatId}:${msg.id}`;
    let hue = 0;
    for (const ch of msg.audio.performer || msg.audio.title) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
    return { style: 'blob', seed, hues: [hue, (hue + 50) % 360] };
  },

  musicChats(s) {
    return s.chatOrder.map((id) => s.chats[id]).filter((c) => c && c.kind !== 'private' && sel.chatAudio(s, c.id).length);
  },

  /** Cover-art spec for a track: its own art, its album's, or a generated one. */
  trackArt(s, track) {
    if (!track) return { style: 'blob', seed: 'none', hues: [210, 250] };
    if (track.art) return track.art;
    const album = track.albumId ? s.albums[track.albumId] : null;
    if (album) return album.art;
    const hue = s.artists[track.artistId]?.hue ?? 210;
    return { style: 'blob', seed: track.id, hues: [hue, (hue + 50) % 360] };
  },

  artistArt(s, artistId) {
    const album = sel.albumsInLibrary(s).find((a) => a.artistId === artistId);
    if (album) return album.art;
    const hue = s.artists[artistId]?.hue ?? 210;
    return { style: 'blob', seed: artistId, hues: [hue, (hue + 40) % 360] };
  },

  playlistArt(playlist) {
    return { style: 'emoji', seed: playlist.id, hues: playlist.hues, emoji: playlist.emoji };
  },
};

// ---------------------------------------------------------------- helpers

const DEFAULT_GENRES = ['pop', 'lofi', 'synthwave', 'house', 'afro', 'ambient'];

function ensureArtist(state, name) {
  const wanted = normalize(name || 'Unknown artist');
  const found = Object.values(state.artists).find((a) => normalize(a.name) === wanted);
  if (found) return [state, found.id];
  const id = uid('a');
  const hue = Math.floor(Math.random() * 360);
  return [{ ...state, artists: { ...state.artists, [id]: { id, name: name || 'Unknown artist', hue } } }, id];
}

function ensureAlbum(state, title, artistId, { year, art } = {}) {
  if (!title) return [state, null];
  const wanted = normalize(title);
  const found = Object.values(state.albums).find((a) => a.artistId === artistId && normalize(a.title) === wanted);
  if (found) return [state, found.id];
  const id = uid('al');
  const hue = state.artists[artistId]?.hue ?? 210;
  const album = { id, title, artistId, year: Number(year) || new Date().getFullYear(), art: art || { style: 'blob', seed: id, hues: [hue, (hue + 50) % 360] } };
  return [{ ...state, albums: { ...state.albums, [id]: album } }, id];
}

function appendItems(playlist, trackIds, by, now) {
  const existing = new Set(playlist.items.map((i) => i.trackId));
  const fresh = [...new Set(trackIds)].filter((id) => !existing.has(id));
  if (!fresh.length) return [playlist, []];
  const sorted = playlist.items.slice().sort(compareRank);
  const ranks = ranksAfter(sorted[sorted.length - 1]?.rank ?? null, fresh.length);
  const items = fresh.map((trackId, i) => ({ id: uid('it'), trackId, rank: ranks[i], addedBy: by, addedAt: now + i }));
  return [{ ...playlist, items: [...playlist.items, ...items], updatedAt: now }, items];
}

/** Creates a track for an audio message (not yet in the library). */
function trackFromMessage(state, chatId, msg, by, now) {
  let next = state;
  let artistId;
  [next, artistId] = ensureArtist(next, msg.audio.performer);
  const id = uid('t');
  const track = {
    id,
    title: msg.audio.title,
    artistId,
    albumId: null,
    no: 0,
    duration: msg.audio.duration,
    synth: msg.audio.synth || { seed: `${chatId}:${msg.id}`, genre: DEFAULT_GENRES[msg.id % DEFAULT_GENRES.length] },
    file: null,
    art: sel.messageArt(next, chatId, msg),
    source: { kind: 'chat', chatId, msgId: msg.id },
    addedAt: now,
    addedBy: by,
  };
  return [{ ...next, tracks: { ...next.tracks, [id]: track } }, id];
}

function nameOf(state, userId) {
  return firstName(state.users[userId]?.name || 'Someone');
}

function pushMessage(state, chatId, message) {
  const list = state.messages[chatId] || [];
  const id = (list[list.length - 1]?.id || 0) + 1;
  return { ...state, messages: { ...state.messages, [chatId]: [...list, { id, date: Date.now(), ...message }] } };
}

// ---------------------------------------------------------------- actions

export function createActions(store) {
  const get = store.get;
  const set = (fn, meta) => store.set(fn, meta);
  const me = () => get().meId || ME;

  function addServiceToGroup(state, pid, text) {
    const groupId = state.playlists[pid]?.groupId;
    return groupId ? pushMessage(state, groupId, { kind: 'service', text }) : state;
  }

  const actions = {
    /** Import audio messages from a chat/channel/Saved Messages. Dedupes by (chat, message). */
    importFromChat(chatId, msgIds, { playlistId = null, by = me() } = {}) {
      let added = [];
      let all = [];
      set((s) => {
        let state = s;
        const now = Date.now();
        const newIds = [];
        for (const msgId of msgIds) {
          const existing = sel.trackForMessage(state, chatId, msgId);
          if (existing) {
            all.push(existing);
            continue;
          }
          // Played from the chat before: reuse that track instead of duplicating it.
          let id = sel.anyTrackForMessage(state, chatId, msgId);
          if (id) {
            const t = state.tracks[id];
            state = { ...state, tracks: { ...state.tracks, [id]: { ...t, addedAt: now, addedBy: by } } };
          } else {
            const msg = (state.messages[chatId] || []).find((m) => m.id === msgId && m.kind === 'audio');
            if (!msg) continue;
            [state, id] = trackFromMessage(state, chatId, msg, by, now);
          }
          newIds.push(id);
          all.push(id);
        }
        if (newIds.length) state = { ...state, libraryIds: [...newIds, ...state.libraryIds] };
        added = newIds;
        if (playlistId && state.playlists[playlistId]) state = actions._addItems(state, playlistId, all, by);
        return state;
      });
      return { added, trackIds: all };
    },

    /**
     * Track ids for audio messages so they can be played straight from a chat,
     * like any Telegram music file. Creates tracks that are not in the library.
     */
    messageTracks(chatId, msgIds) {
      const ids = [];
      set((s) => {
        let state = s;
        const now = Date.now();
        for (const msgId of msgIds) {
          let id = sel.anyTrackForMessage(state, chatId, msgId);
          if (!id) {
            const msg = (state.messages[chatId] || []).find((m) => m.id === msgId && m.kind === 'audio');
            if (!msg) continue;
            [state, id] = trackFromMessage(state, chatId, msg, msg.from || me(), now);
          }
          ids.push(id);
        }
        return state;
      });
      return ids;
    },

    /** Add device files (already stored in IndexedDB) as library tracks. */
    importDeviceTracks(records, { playlistId = null, by = me() } = {}) {
      const ids = [];
      set((s) => {
        let state = s;
        const now = Date.now();
        for (const r of records) {
          let artistId;
          let albumId;
          [state, artistId] = ensureArtist(state, r.artist);
          [state, albumId] = ensureAlbum(state, r.album, artistId, { year: r.year });
          const id = r.id || uid('t');
          state = {
            ...state,
            tracks: {
              ...state.tracks,
              [id]: {
                id,
                title: r.title,
                artistId,
                albumId,
                no: 0,
                duration: r.duration || 0,
                synth: null,
                file: { key: r.fileKey, mime: r.mime, size: r.size, name: r.name },
                art: r.art || null,
                source: { kind: 'device' },
                addedAt: now,
                addedBy: by,
              },
            },
          };
          ids.push(id);
        }
        state = { ...state, libraryIds: [...ids, ...state.libraryIds] };
        if (playlistId && state.playlists[playlistId]) state = actions._addItems(state, playlistId, ids, by);
        return state;
      });
      return ids;
    },

    _addItems(state, pid, trackIds, by) {
      const playlist = state.playlists[pid];
      const [next, items] = appendItems(playlist, trackIds, by, Date.now());
      if (!items.length) return state;
      let out = { ...state, playlists: { ...state.playlists, [pid]: next } };
      if (next.memberIds.length > 1) {
        const title = items.length === 1 ? `«${state.tracks[items[0].trackId]?.title}»` : `${items.length} songs`;
        out = addServiceToGroup(out, pid, `${nameOf(state, by)} added ${title} to the playlist`);
      }
      return out;
    },

    addToPlaylist(pid, trackIds, by = me()) {
      let count = 0;
      set((s) => {
        if (!s.playlists[pid]) return s;
        const before = s.playlists[pid].items.length;
        const next = actions._addItems(s, pid, trackIds, by);
        count = next.playlists[pid].items.length - before;
        return next;
      });
      return count;
    },

    removeFromPlaylist(pid, itemId) {
      let removed = null;
      set((s) => {
        const p = s.playlists[pid];
        if (!p) return s;
        removed = p.items.find((i) => i.id === itemId) || null;
        if (!removed) return s;
        return { ...s, playlists: { ...s.playlists, [pid]: { ...p, items: p.items.filter((i) => i.id !== itemId), updatedAt: Date.now() } } };
      });
      return removed;
    },

    restorePlaylistItem(pid, item) {
      set((s) => {
        const p = s.playlists[pid];
        if (!p || p.items.some((i) => i.id === item.id)) return s;
        return { ...s, playlists: { ...s.playlists, [pid]: { ...p, items: [...p.items, item] } } };
      });
    },

    /** Move an item to `toIndex` (index in the sorted list without the item). Only its rank changes. */
    moveItem(pid, itemId, toIndex) {
      set((s) => {
        const p = s.playlists[pid];
        if (!p) return s;
        const sorted = playlistItems(s, pid);
        const from = sorted.findIndex((i) => i.id === itemId);
        if (from < 0) return s;
        const clamped = Math.max(0, Math.min(toIndex, sorted.length - 1));
        if (clamped === from) return s;
        const rank = rankForMove(sorted, from, clamped);
        const items = p.items.map((i) => (i.id === itemId ? { ...i, rank } : i));
        return { ...s, playlists: { ...s.playlists, [pid]: { ...p, items, updatedAt: Date.now() } } };
      });
    },

    createPlaylist({ title, emoji = '🎵', hues = [268, 312], memberIds = [], createGroup = false, membersCanEdit = true }) {
      const id = uid('pl');
      set((s) => {
        const now = Date.now();
        const members = [me(), ...memberIds.filter((m) => m !== me())];
        let state = {
          ...s,
          playlists: {
            ...s.playlists,
            [id]: { id, title, emoji, hues, ownerId: me(), memberIds: members, items: [], groupId: null, listenMode: 'together', membersCanEdit, createdAt: now, updatedAt: now },
          },
          playlistOrder: [id, ...s.playlistOrder],
        };
        if (createGroup && members.length > 1) state = actions._createGroup(state, id);
        return state;
      });
      return id;
    },

    _createGroup(state, pid) {
      const p = state.playlists[pid];
      const groupId = uid('gr');
      const who = nameOf(state, me());
      const chat = { id: groupId, kind: 'group', title: p.title, color: Math.floor(Math.random() * 7), emoji: p.emoji, memberIds: p.memberIds.slice(), playlistId: pid, unread: 0 };
      let out = {
        ...state,
        chats: { ...state.chats, [groupId]: chat },
        chatOrder: [groupId, ...state.chatOrder],
        playlists: { ...state.playlists, [pid]: { ...p, groupId } },
      };
      out = pushMessage(out, groupId, { kind: 'service', text: `${who} created the group «${p.title}»` });
      out = pushMessage(out, groupId, { kind: 'service', text: `${who} linked the playlist «${p.title}»` });
      return out;
    },

    createGroupFor(pid) {
      set((s) => (s.playlists[pid] && !s.playlists[pid].groupId ? actions._createGroup(s, pid) : s));
      return get().playlists[pid]?.groupId || null;
    },

    linkGroup(pid, chatId) {
      set((s) => {
        const p = s.playlists[pid];
        const chat = s.chats[chatId];
        if (!p || !chat) return s;
        let out = {
          ...s,
          playlists: { ...s.playlists, [pid]: { ...p, groupId: chatId } },
          chats: { ...s.chats, [chatId]: { ...chat, playlistId: pid } },
        };
        out = pushMessage(out, chatId, { kind: 'service', text: `${nameOf(s, me())} linked the playlist «${p.title}»` });
        return out;
      });
    },

    unlinkGroup(pid) {
      set((s) => {
        const p = s.playlists[pid];
        if (!p?.groupId) return s;
        const chat = s.chats[p.groupId];
        let out = { ...s, playlists: { ...s.playlists, [pid]: { ...p, groupId: null } } };
        if (chat) {
          out = { ...out, chats: { ...out.chats, [chat.id]: { ...chat, playlistId: null } } };
          out = pushMessage(out, chat.id, { kind: 'service', text: `${nameOf(s, me())} unlinked the playlist «${p.title}»` });
        }
        return out;
      });
    },

    renamePlaylist(pid, title) {
      const clean = String(title).trim();
      if (!clean) return;
      set((s) => (s.playlists[pid] ? { ...s, playlists: { ...s.playlists, [pid]: { ...s.playlists[pid], title: clean } } } : s));
    },

    setPlaylistLook(pid, { emoji, hues }) {
      set((s) => (s.playlists[pid] ? { ...s, playlists: { ...s.playlists, [pid]: { ...s.playlists[pid], emoji: emoji ?? s.playlists[pid].emoji, hues: hues ?? s.playlists[pid].hues } } } : s));
    },

    deletePlaylist(pid) {
      let snapshot = null;
      set((s) => {
        const p = s.playlists[pid];
        if (!p) return s;
        snapshot = { playlist: p, index: s.playlistOrder.indexOf(pid), session: s.sessions[pid] || null };
        const { [pid]: _gone, ...rest } = s.playlists;
        const { [pid]: _session, ...sessions } = s.sessions;
        return { ...s, playlists: rest, sessions, playlistOrder: s.playlistOrder.filter((id) => id !== pid) };
      });
      return snapshot;
    },

    restorePlaylist(snapshot) {
      if (!snapshot) return;
      set((s) => {
        const order = s.playlistOrder.slice();
        order.splice(Math.max(0, snapshot.index), 0, snapshot.playlist.id);
        return {
          ...s,
          playlists: { ...s.playlists, [snapshot.playlist.id]: snapshot.playlist },
          playlistOrder: order,
          sessions: snapshot.session ? { ...s.sessions, [snapshot.playlist.id]: snapshot.session } : s.sessions,
        };
      });
    },

    addMembers(pid, userIds, by = me()) {
      let added = [];
      set((s) => {
        const p = s.playlists[pid];
        if (!p) return s;
        added = [...new Set(userIds)].filter((id) => !p.memberIds.includes(id) && s.users[id]);
        if (!added.length) return s;
        let out = { ...s, playlists: { ...s.playlists, [pid]: { ...p, memberIds: [...p.memberIds, ...added] } } };
        if (p.groupId && s.chats[p.groupId]) {
          const chat = s.chats[p.groupId];
          out = { ...out, chats: { ...out.chats, [chat.id]: { ...chat, memberIds: [...new Set([...(chat.memberIds || []), ...added])] } } };
          const names = added.map((id) => nameOf(s, id));
          out = pushMessage(out, chat.id, { kind: 'service', text: `${nameOf(s, by)} added ${names.join(', ')}` });
        }
        return out;
      });
      return added;
    },

    removeMember(pid, userId) {
      set((s) => {
        const p = s.playlists[pid];
        if (!p || userId === p.ownerId) return s;
        return { ...s, playlists: { ...s.playlists, [pid]: { ...p, memberIds: p.memberIds.filter((id) => id !== userId) } } };
      });
    },

    setMembersCanEdit(pid, value) {
      set((s) => (s.playlists[pid] ? { ...s, playlists: { ...s.playlists, [pid]: { ...s.playlists[pid], membersCanEdit: Boolean(value) } } } : s));
    },

    setListenMode(pid, mode) {
      set((s) => (s.playlists[pid] ? { ...s, playlists: { ...s.playlists, [pid]: { ...s.playlists[pid], listenMode: mode } } } : s));
    },

    setSession(pid, patch) {
      set((s) => {
        const current = s.sessions[pid] || { listeners: [], startedBy: me(), clock: null };
        return { ...s, sessions: { ...s.sessions, [pid]: { ...current, ...patch } } };
      });
    },

    sendMessage(chatId, message) {
      set((s) => pushMessage(s, chatId, { from: me(), ...message }));
    },

    markRead(chatId) {
      set((s) => (s.chats[chatId]?.unread ? { ...s, chats: { ...s.chats, [chatId]: { ...s.chats[chatId], unread: 0 } } } : s));
    },

    removeFromLibrary(trackId) {
      let index = -1;
      set((s) => {
        index = s.libraryIds.indexOf(trackId);
        if (index < 0) return s;
        return { ...s, libraryIds: s.libraryIds.filter((id) => id !== trackId) };
      });
      return index;
    },

    restoreToLibrary(trackId, index = 0) {
      set((s) => {
        if (s.libraryIds.includes(trackId)) return s;
        const ids = s.libraryIds.slice();
        ids.splice(Math.max(0, index), 0, trackId);
        return { ...s, libraryIds: ids };
      });
    },

    setSetting(key, value) {
      set((s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
    },

    setUi(key, value) {
      set((s) => (s.ui[key] === value ? s : { ...s, ui: { ...s.ui, [key]: value } }));
    },
  };

  return actions;
}

export { rankBetween };
