// Playback controller: owns the play queue and drives the AudioEngine.
//
// A queue is built from a *context* — a playlist, the library, an artist, an
// album or an explicit list. For playlists the queue keys are playlist item
// ids and the queue follows the playlist live: when any member reorders or adds
// songs, playback order updates without interrupting the current song.

import { Emitter } from '../core/emitter.js';
import { sel } from './library.js';
import { shuffle as shuffleList, mulberry32 } from '../core/random.js';

export function sameContext(a, b) {
  return Boolean(a && b && a.type === b.type && (a.id ?? null) === (b.id ?? null));
}

export function createPlayer({ store, engine }) {
  const events = new Emitter();
  let context = null;
  let keys = [];
  let index = -1;
  let loadToken = 0;
  let snapshot = false; // true when the queue was shuffled or reordered locally

  function trackIdFor(key) {
    if (!context || key == null) return null;
    if (context.type === 'playlist') {
      const item = store.get().playlists[context.id]?.items.find((i) => i.id === key);
      return item?.trackId ?? null;
    }
    return key;
  }

  function keysFor(ctx) {
    const s = store.get();
    switch (ctx.type) {
      case 'playlist':
        return sel.playlistItems(s, ctx.id).map((i) => i.id);
      case 'library':
        return sel.libraryTracks(s).map((t) => t.id);
      case 'artist':
        return sel.artistTracks(s, ctx.id).map((t) => t.id);
      case 'album':
        return sel.albumTracks(s, ctx.id).map((t) => t.id);
      case 'list':
        return (ctx.ids || []).slice();
      default:
        return [];
    }
  }

  function publish(origin = 'local', extra = {}) {
    const key = keys[index] ?? null;
    store.set((s) => ({
      ...s,
      player: {
        context,
        keys: keys.slice(),
        index,
        key,
        trackId: trackIdFor(key),
        playing: engine.playing,
        loading: false,
        ...extra,
      },
    }));
    events.emit('change', { origin, key, trackId: trackIdFor(key), playing: engine.playing });
  }

  async function load(position = 0, autoplay = true, origin = 'local') {
    const key = keys[index];
    const trackId = trackIdFor(key);
    const track = store.get().tracks[trackId];
    if (!track) return;
    const token = ++loadToken;
    store.set((s) => ({ ...s, player: { ...(s.player || {}), context, key, trackId, keys: keys.slice(), index, loading: true } }));
    await engine.load(track, { position });
    if (token !== loadToken) return;
    if (autoplay) engine.play();
    updateMediaSession(track);
    publish(origin);
  }

  /** Start playing `context` at `startKey` (item id for playlists, track id otherwise). */
  async function playContext(ctx, startKey = null, { position = 0, shuffle = false, autoplay = true, origin = 'local' } = {}) {
    context = { ...ctx };
    keys = keysFor(context);
    snapshot = false;
    if (shuffle) {
      const rnd = mulberry32((Date.now() & 0xffffffff) >>> 0);
      const rest = shuffleList(rnd, keys.filter((k) => k !== startKey));
      keys = startKey ? [startKey, ...rest] : rest;
      snapshot = true;
    }
    index = startKey != null ? keys.indexOf(startKey) : 0;
    if (index < 0) index = 0;
    if (!keys.length) return;
    await load(position, autoplay, origin);
  }

  function step(delta, origin = 'local') {
    if (!keys.length) return;
    index = (index + delta + keys.length) % keys.length;
    return load(0, true, origin);
  }

  const api = {
    on: (type, fn) => events.on(type, fn),
    playContext,
    next: (origin) => step(1, origin),
    prev(origin) {
      if (engine.position > 3) {
        engine.seek(0);
        publish(origin);
        return;
      }
      return step(-1, origin);
    },
    async jumpTo(key, { position = 0, origin = 'local' } = {}) {
      const i = keys.indexOf(key);
      if (i < 0) return;
      index = i;
      await load(position, true, origin);
    },
    play(origin = 'local') {
      if (!engine.track) return;
      engine.play();
      publish(origin);
    },
    pause(origin = 'local') {
      engine.pause();
      publish(origin);
    },
    toggle(origin = 'local') {
      if (engine.playing) api.pause(origin);
      else api.play(origin);
    },
    seek(seconds, origin = 'local') {
      engine.seek(seconds);
      publish(origin, { seekedAt: Date.now() });
    },
    seekBy(delta, origin = 'local') {
      api.seek(engine.position + delta, origin);
    },
    /** Local queue reorder (non-playlist contexts). Playlist order goes through actions.moveItem. */
    moveInQueue(fromIndex, toIndex) {
      if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= keys.length) return;
      const current = keys[index];
      const [moved] = keys.splice(fromIndex, 1);
      keys.splice(Math.max(0, Math.min(toIndex, keys.length)), 0, moved);
      index = keys.indexOf(current);
      snapshot = true;
      publish('local');
    },
    stop() {
      engine.pause();
      loadToken++;
      context = null;
      keys = [];
      index = -1;
      store.set((s) => ({ ...s, player: null }));
      events.emit('change', { origin: 'local', key: null, trackId: null, playing: false });
    },
    get context() {
      return context;
    },
    get key() {
      return keys[index] ?? null;
    },
    get trackId() {
      return trackIdFor(keys[index]);
    },
    get playing() {
      return engine.playing;
    },
    get position() {
      return engine.position;
    },
    get duration() {
      return engine.duration;
    },
    get keys() {
      return keys.slice();
    },
    get index() {
      return index;
    },
    isPlayingContext(ctx) {
      return sameContext(context, ctx);
    },
  };

  // Follow live playlist edits (reorders, songs added by other members).
  store.watch(
    (s) => (context?.type === 'playlist' ? s.playlists[context.id]?.items ?? null : null),
    (items) => {
      if (!items || !context || snapshot) return;
      const current = keys[index];
      keys = sel.playlistItems(store.get(), context.id).map((i) => i.id);
      const found = keys.indexOf(current);
      if (found >= 0) index = found;
      else index = Math.min(Math.max(index, 0), keys.length - 1);
      publish('sync');
    },
  );

  engine.on('ended', () => {
    if (keys.length) step(1, 'auto');
  });
  engine.on('state', () => publish('engine'));

  // Lock-screen / headset controls.
  if ('mediaSession' in navigator) {
    const handlers = {
      play: () => api.play(),
      pause: () => api.pause(),
      previoustrack: () => api.prev(),
      nexttrack: () => api.next(),
      seekbackward: () => api.seekBy(-10),
      seekforward: () => api.seekBy(10),
      seekto: (e) => api.seek(e.seekTime),
    };
    for (const [action, fn] of Object.entries(handlers)) {
      try {
        navigator.mediaSession.setActionHandler(action, fn);
      } catch {
        /* unsupported action */
      }
    }
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const s = store.get();
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: s.artists[track.artistId]?.name || '',
      album: s.albums[track.albumId]?.title || (context?.type === 'playlist' ? s.playlists[context.id]?.title : '') || '',
    });
  }

  return api;
}
