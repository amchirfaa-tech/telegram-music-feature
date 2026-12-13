// Listening Together + collaborative playlist presence.
//
// Sync model (see docs/ARCHITECTURE.md §6): a session holds one authoritative
// playback clock { key, position, playing, at }. Every client derives the
// expected position from it, so joining late or rejoining after listening
// solo lands on exactly what the others hear. In this prototype the server
// and the other members are simulated locally; the math is the real thing.

import { Emitter } from '../core/emitter.js';
import { ME, REACTIONS } from './constants.js';
import { sel, playlistItems } from './library.js';
import { firstName } from '../core/format.js';

// ------------------------------------------------------------ pure sync math

/**
 * Where a session is at `now`. `order` = [{ key, duration }] in playlist order.
 * Playback loops over the playlist, like a party queue.
 */
export function sessionPositionAt(clock, now, order) {
  if (!clock || !order.length) return null;
  let index = order.findIndex((o) => o.key === clock.key);
  if (index < 0) index = 0;
  const offsets = [];
  let total = 0;
  for (const o of order) {
    offsets.push(total);
    total += Math.max(0, o.duration);
  }
  if (total <= 0) return { key: order[index].key, index, position: 0 };
  const elapsed = clock.playing ? Math.max(0, (now - clock.at) / 1000) : 0;
  let absolute = offsets[index] + Math.max(0, clock.position) + elapsed;
  absolute = ((absolute % total) + total) % total;
  let i = order.length - 1;
  while (i > 0 && offsets[i] > absolute) i--;
  return { key: order[i].key, index: i, position: absolute - offsets[i] };
}

/** How a client should correct its local position toward the session's. */
export function driftCorrection(local, target, { tolerance = 0.08, hardLimit = 0.75, maxRate = 0.05 } = {}) {
  const drift = target - local;
  const size = Math.abs(drift);
  if (size <= tolerance) return { action: 'none', drift, rate: 1 };
  if (size >= hardLimit) return { action: 'seek', drift, rate: 1, to: target };
  const rate = 1 + Math.max(-maxRate, Math.min(maxRate, drift / 4));
  return { action: 'nudge', drift, rate };
}

/**
 * NTP-style server clock offset from ping samples { sent, server, received }
 * (ms). Uses the sample with the smallest round trip.
 */
export function estimateClockOffset(samples) {
  if (!samples.length) return { offset: 0, rtt: Infinity };
  let best = null;
  for (const s of samples) {
    const rtt = s.received - s.sent;
    if (rtt < 0) continue;
    if (!best || rtt < best.rtt) best = { rtt, offset: s.server - (s.sent + s.received) / 2 };
  }
  return best || { offset: 0, rtt: Infinity };
}

// ------------------------------------------------------------ live session

export function createCollab({ store, player, actions }) {
  const events = new Emitter();
  let ambientTimer = 0;
  let ambient = true;
  let visiblePlaylist = null;

  const state = () => store.get();
  const playlist = (pid) => state().playlists[pid];
  const shared = (pid) => sel.isShared(state(), pid);

  function order(pid) {
    const s = state();
    return playlistItems(s, pid).map((i) => ({ key: i.id, duration: s.tracks[i.trackId]?.duration || 0 }));
  }

  function isTogether(pid) {
    const p = playlist(pid);
    return Boolean(p && shared(pid) && p.listenMode === 'together');
  }

  /** Am I currently playing this playlist in sync with the session? */
  function inSession(pid) {
    return isTogether(pid) && player.isPlayingContext({ type: 'playlist', id: pid });
  }

  /** Other members currently listening (simulated presence). */
  function liveListeners(pid) {
    const session = sel.session(state(), pid);
    if (!session) return [];
    return session.listeners.filter((id) => id !== ME && playlist(pid)?.memberIds.includes(id));
  }

  function sessionPosition(pid) {
    const session = sel.session(state(), pid);
    return sessionPositionAt(session?.clock, Date.now(), order(pid));
  }

  // When I control playback of a together-playlist, my state becomes the session clock.
  player.on('change', ({ origin }) => {
    const ctx = player.context;
    if (origin === 'sync' || !ctx || ctx.type !== 'playlist' || !isTogether(ctx.id)) return;
    const session = sel.session(state(), ctx.id);
    const listeners = new Set(session?.listeners || []);
    if (player.playing) listeners.add(ME);
    actions.setSession(ctx.id, {
      listeners: [...listeners],
      clock: { key: player.key, position: player.position, playing: player.playing, at: Date.now() },
    });
  });

  const api = {
    on: (type, fn) => events.on(type, fn),
    isTogether,
    inSession,
    liveListeners,
    sessionPosition,

    /** Join (or start) Listening Together and sync to the session clock. */
    async join(pid) {
      if (!shared(pid)) return null;
      actions.setListenMode(pid, 'together');
      const others = liveListeners(pid);
      const pos = others.length ? sessionPosition(pid) : null;
      if (pos) {
        await player.playContext({ type: 'playlist', id: pid }, pos.key, { position: pos.position, origin: 'join' });
      } else if (!player.isPlayingContext({ type: 'playlist', id: pid })) {
        await player.playContext({ type: 'playlist', id: pid }, null, { origin: 'join' });
      } else {
        player.play('join');
      }
      const session = sel.session(state(), pid);
      actions.setSession(pid, { listeners: [...new Set([...(session?.listeners || []), ME])] });
      events.emit('joined', { pid, synced: Boolean(pos), position: pos });
      return pos;
    },

    /** Keep the playlist but stop following the group. */
    leave(pid) {
      actions.setListenMode(pid, 'solo');
      const session = sel.session(state(), pid);
      if (session) {
        // The others keep listening from the current point.
        const pos = inSessionNow(pid) ? { key: player.key, position: player.position } : sessionPosition(pid);
        actions.setSession(pid, {
          listeners: session.listeners.filter((id) => id !== ME),
          clock: pos ? { key: pos.key, position: pos.position, playing: true, at: Date.now() } : session.clock,
        });
      }
      events.emit('left', { pid });
    },

    setVisiblePlaylist(pid) {
      visiblePlaylist = pid;
    },

    react(pid, emoji, userId = ME) {
      events.emit('reaction', { pid, userId, emoji });
    },

    setAmbient(on) {
      ambient = Boolean(on);
      events.emit('ambient', ambient);
    },
    get ambient() {
      return ambient;
    },

    // ---- simulated remote activity (driven by timers and the presenter panel)
    simulate: {
      reaction(pid = visiblePlaylist) {
        const live = liveListeners(pid);
        if (!live.length) return false;
        const userId = live[Math.floor(Math.random() * live.length)];
        api.react(pid, REACTIONS[Math.floor(Math.random() * REACTIONS.length)], userId);
        return true;
      },

      memberAddsSong(pid = visiblePlaylist || 'pl_party') {
        const s = state();
        const p = s.playlists[pid];
        if (!p) return null;
        const others = p.memberIds.filter((id) => id !== ME);
        if (!others.length) return null;
        const inPlaylist = new Set(p.items.map((i) => i.trackId));
        const candidates = sel.libraryTracks(s).filter((t) => !inPlaylist.has(t.id));
        const userId = others[Math.floor(Math.random() * others.length)];
        let trackId = candidates[Math.floor(Math.random() * candidates.length)]?.id;
        if (!trackId) {
          // Import something fresh from a channel the member follows.
          const chat = ['ch_lofi', 'ch_afro', 'gr_crew', 'ch_synth'].find((c) => sel.chatAudio(s, c).some((m) => !sel.trackForMessage(s, c, m.id)));
          const msg = chat && sel.chatAudio(s, chat).find((m) => !sel.trackForMessage(s, chat, m.id));
          if (!msg) return null;
          trackId = actions.importFromChat(chat, [msg.id], { by: userId }).trackIds[0];
        }
        actions.addToPlaylist(pid, [trackId], userId);
        const item = playlist(pid).items.find((i) => i.trackId === trackId);
        events.emit('remote-add', { pid, userId, trackId, itemId: item?.id });
        return { userId, trackId };
      },

      memberJoins(pid = visiblePlaylist || 'pl_party') {
        const s = state();
        const p = s.playlists[pid];
        if (!p) return null;
        const candidate = Object.keys(s.users).find((id) => id !== ME && !p.memberIds.includes(id));
        if (!candidate) return null;
        const [owner] = p.memberIds.filter((id) => id !== ME);
        actions.addMembers(pid, [candidate], owner || ME);
        const session = sel.session(state(), pid);
        if (session) actions.setSession(pid, { listeners: [...new Set([...session.listeners, candidate])] });
        events.emit('member-joined', { pid, userId: candidate });
        return candidate;
      },

      memberSkips(pid = visiblePlaylist || 'pl_party') {
        const live = liveListeners(pid);
        if (!live.length || !inSession(pid)) return null;
        const userId = live[Math.floor(Math.random() * live.length)];
        player.next('remote');
        events.emit('remote-skip', { pid, userId });
        return userId;
      },
    },
  };

  function inSessionNow(pid) {
    return player.isPlayingContext({ type: 'playlist', id: pid }) && player.playing;
  }

  // Ambient reactions from the other listeners while you listen together.
  function scheduleAmbient() {
    clearTimeout(ambientTimer);
    ambientTimer = setTimeout(() => {
      const pid = visiblePlaylist;
      if (ambient && pid && inSession(pid) && player.playing && !document.hidden) api.simulate.reaction(pid);
      scheduleAmbient();
    }, 5000 + Math.random() * 6000);
  }
  scheduleAmbient();

  return api;
}

export const displayName = (user) => (user?.id === ME ? 'You' : firstName(user?.name));
