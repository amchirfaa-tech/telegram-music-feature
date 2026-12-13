// Split-screen player (50/50).
//
// Top half, the "social stage": now playing, playback controls, quick actions
// (Add member, Group chat, listening mode) and the floating member bubbles of
// a collaborative playlist, lit by colours taken from the cover.
// Bottom half: the live tracklist. Tap a song to play it, drag ≡ to reorder.
//
// The same screen serves every queue (playlist, library, artist, album, list);
// playlist-only parts appear when the context is a playlist.

import { h, localRect, prefersReducedMotion, reconcile, announce, revealIn } from '../../core/dom.js';
import { icon } from '../icons.js';
import { sel } from '../../domain/library.js';
import { artPalette } from '../art.js';
import { onFrame } from '../../core/ticker.js';
import { arrayEqual } from '../../core/store.js';
import { trackRow, markPlaying } from '../components/track-row.js';
import { cover, iconButton, button, avatar, emptyState } from '../components/common.js';
import { createSeekSlider } from '../components/slider.js';
import { createBubbles } from '../components/bubbles.js';
import { createVisualizer } from '../components/visualizer.js';
import { enableReorder } from '../components/reorder.js';
import { toast } from '../components/toast.js';
import { openAddMusic, openAddMembers, openMembers, openTrackMenu, openPlaylistMenu, openListenMode, joinTogether } from '../flows.js';
import { plural, formatTotal, joinNames, firstName } from '../../core/format.js';
import { REACTIONS } from '../../domain/constants.js';
import { scope, liveDot } from './shared.js';

function describe(s, ctx) {
  switch (ctx.type) {
    case 'playlist':
      return { title: s.playlists[ctx.id]?.title || 'Playlist', kicker: 'Playlist' };
    case 'artist':
      return { title: s.artists[ctx.id]?.name || 'Artist', kicker: 'Artist' };
    case 'album':
      return { title: s.albums[ctx.id]?.title || 'Album', kicker: `Album by ${s.artists[s.albums[ctx.id]?.artistId]?.name || 'Unknown artist'}` };
    case 'library':
      return { title: 'Music', kicker: 'All songs' };
    default:
      return { title: ctx.title || 'Now playing', kicker: 'Queue' };
  }
}

function idleArt(s, ctx) {
  switch (ctx.type) {
    case 'playlist':
      return s.playlists[ctx.id] ? sel.playlistArt(s.playlists[ctx.id]) : { style: 'emoji', seed: 'pl', hues: [268, 312] };
    case 'artist':
      return sel.artistArt(s, ctx.id);
    case 'album':
      return s.albums[ctx.id]?.art;
    default:
      return { style: 'emoji', seed: 'music', hues: [212, 262], emoji: '🎧' };
  }
}

function pillButton(iconName, label, onClick, extra = null) {
  return h(
    'button',
    { type: 'button', class: 'pill-btn ripple', onclick: onClick },
    icon(iconName, 18),
    h('span', { class: 'pill-btn__label' }, label),
    extra,
  );
}

export function playerScreen(app, { context }) {
  const { store, player, collab, actions, engine } = app;
  const ctx = { ...context };
  const pid = ctx.type === 'playlist' ? ctx.id : null;
  const life = scope();
  let visible = false;
  let stopProgress = null;
  let lastPaletteKey = null;
  let lastListMode = null;
  let ctaKey = null;
  let lastTrackId = null;
  let geom = null;

  // ------------------------------------------------------------ stage DOM

  const bgHost = h('div', { class: 'stage__bg', 'aria-hidden': 'true' });
  const canvas = h('canvas', { class: 'stage__viz', 'aria-hidden': 'true' });
  const bubbleLayer = h('div', { class: 'stage__bubbles', role: 'list', 'aria-label': 'Playlist members' });

  const titleEl = h('h1', { class: 'stage__title' });
  const subtitleBtn = h('button', { type: 'button', class: 'stage__subtitle', onclick: () => pid && openMembers(app, pid) });
  const bar = h(
    'header',
    { class: 'stage__bar' },
    iconButton('back', 'Back', () => app.router.pop(), { className: 'stage__icon' }),
    h('div', { class: 'stage__heading' }, titleEl, subtitleBtn),
    pid ? iconButton('more', 'Playlist options', (e) => openPlaylistMenu(app, e.currentTarget, pid), { className: 'stage__icon' }) : h('span', { class: 'stage__icon-spacer' }),
  );

  const chatBadge = h('span', { class: 'pill-btn__badge', hidden: true });
  const addMemberBtn = pillButton('personAdd', 'Add member', () => openAddMembers(app, pid));
  const chatBtn = pillButton('chat', 'Group chat', () => app.openGroupChat(pid), chatBadge);
  const modeBtn = pillButton('headphones', 'Together', () => openListenMode(app, pid));
  modeBtn.classList.add('pill-btn--mode');
  const actionsRow = h('div', { class: 'stage__actions' }, addMemberBtn, chatBtn, modeBtn);

  const artBox = h('div', { class: 'stage__art' });

  const trackTitle = h('h2', { class: 'stage__track' });
  const trackSub = h('p', { class: 'stage__artist' });
  const reactionBar = h(
    'div',
    { class: 'reaction-bar', role: 'menu', 'aria-label': 'Send a reaction' },
    REACTIONS.map((emoji) =>
      h('button', { type: 'button', class: 'reaction-bar__btn', role: 'menuitem', 'aria-label': `React with ${emoji}`, onclick: () => sendReaction(emoji) }, emoji),
    ),
  );
  reactionBar.hidden = true;
  const reactBtn = iconButton('smile', 'Send a reaction', () => toggleReactions(), { className: 'stage__react' });
  const nowRow = h('div', { class: 'stage__now' }, h('div', { class: 'stage__titles' }, trackTitle, trackSub), h('div', { class: 'stage__react-wrap' }, reactionBar, reactBtn));

  const seek = createSeekSlider({ label: 'Song position', className: 'stage__seek', onSeek: (pos) => player.seek(pos) });

  const ctrl = (name, label, onClick) => h('button', { type: 'button', class: 'ctrl ripple', 'aria-label': label, title: label, onclick: onClick }, icon(name, name.endsWith('10') ? 26 : 30));
  const playBtn = h('button', { type: 'button', class: 'ctrl ctrl--main ripple', 'aria-label': 'Play', onclick: () => player.toggle() }, icon('play', 34));
  const controls = h(
    'div',
    { class: 'stage__controls' },
    ctrl('replay10', 'Back 10 seconds', () => player.seekBy(-10)),
    ctrl('prev', 'Previous song', () => player.prev()),
    playBtn,
    ctrl('next', 'Next song', () => player.next()),
    ctrl('forward10', 'Forward 10 seconds', () => player.seekBy(10)),
  );

  // Idle: nothing from this queue is playing yet. The header already names the
  // playlist and the tracklist counts its songs, so the stage only says who is
  // listening right now and offers the ways to start.
  const idleLive = h('p', { class: 'stage__live-line' });
  const idleCta = h('div', { class: 'stage__cta' });
  const idleBox = h('div', { class: 'stage__idle' }, idleLive, idleCta);

  const stage = h(
    'div',
    { class: 'stage is-idle' },
    bgHost,
    canvas,
    bubbleLayer,
    bar,
    pid ? actionsRow : h('div', { class: 'stage__actions stage__actions--empty' }),
    artBox,
    h('div', { class: 'stage__active' }, nowRow, seek.el, controls),
    idleBox,
  );

  // ------------------------------------------------------------ tracklist DOM

  const listTitle = h('h2', { class: 'tracklist__title' });
  const addSongsBtn = button('Add songs', { icon: 'plus', variant: 'tonal', size: 'sm', onClick: () => openAddMusic(app, { playlistId: pid }) });
  const list = h('ul', { class: 'track-list track-list--queue', 'aria-label': pid ? 'Songs in this playlist' : 'Queue' });
  const emptyBox = h('div', { class: 'tracklist__empty' });
  const listScroll = h('div', { class: 'tracklist__scroll' }, list, emptyBox);
  const tracklist = h('section', { class: 'tracklist', 'aria-labelledby': 'tracklist-title' }, h('div', { class: 'tracklist__head' }, listTitle, addSongsBtn), listScroll);
  listTitle.id = 'tracklist-title';

  const el = h('section', { class: 'player' }, stage, tracklist);

  // ------------------------------------------------------------ helpers

  const state = () => store.get();
  const isActive = () => player.isPlayingContext(ctx) && Boolean(state().player?.trackId);
  const isShared = () => Boolean(pid && sel.isShared(state(), pid));

  function measure() {
    if (!stage.isConnected || !stage.offsetWidth) return null;
    const a = localRect(artBox, stage);
    geom = { x: a.x, y: a.y, width: a.width, height: a.height };
    return geom;
  }

  const bubbles = createBubbles({
    layer: bubbleLayer,
    getBounds: () => {
      const a = geom || measure() || { x: 120, y: 120, width: 160, height: 160 };
      // Keep the drift lanes beside the cover, clear of the action pills above
      // and the now-playing text below.
      return { width: stage.offsetWidth || 412, top: a.y + 24, bottom: Math.max(a.y + a.height - 36, a.y + 30), artLeft: a.x, artRight: a.x + a.width };
    },
    getLevel: () => (state().player?.playing ? engine.levels().level : 0),
    origin: () => {
      if (addMemberBtn.hidden || !addMemberBtn.isConnected) return null;
      const r = localRect(addMemberBtn, stage);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    },
  });

  const viz = createVisualizer(canvas, {
    getLevels: () => engine.levels(),
    getCenter: () => {
      const a = geom || measure();
      return a ? { x: a.x + a.width / 2, y: a.y + a.height / 2, size: a.width } : null;
    },
  });

  function setCover(spec, key) {
    if (artBox.dataset.key === key) return;
    artBox.dataset.key = key;
    const img = cover(spec, 320, { radius: 26, className: 'stage__cover' });
    const old = [...artBox.children];
    artBox.append(img);
    if (old.length && visible && !prefersReducedMotion()) {
      img.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () =>
        old.forEach((o) => o.remove());
    } else {
      old.forEach((o) => o.remove());
    }
  }

  function setPalette(spec) {
    const key = JSON.stringify([spec?.style, spec?.seed, spec?.hues]);
    if (key === lastPaletteKey) return;
    lastPaletteKey = key;
    const pal = artPalette(spec);
    const layer = h('div', { class: 'stage__bg-layer', style: { '--base': pal.base, '--c1': pal.c1, '--c2': pal.c2, '--c3': pal.c3 } });
    bgHost.append(layer);
    const cleanup = () => {
      while (bgHost.children.length > 1) bgHost.firstElementChild.remove();
    };
    if (bgHost.children.length > 1 && visible && !prefersReducedMotion()) {
      layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }).onfinish = cleanup;
    } else {
      cleanup();
    }
    stage.style.setProperty('--stage-glow', pal.glow);
    viz.setColors(pal.c1, pal.glow);
  }

  function contextItems(s) {
    if (pid) {
      return sel
        .playlistItems(s, pid)
        .map((item) => ({ key: item.id, track: s.tracks[item.trackId], item }))
        .filter((x) => x.track);
    }
    let ids;
    if (player.isPlayingContext(ctx) && s.player?.keys) ids = s.player.keys;
    else if (ctx.type === 'library') ids = s.libraryIds;
    else if (ctx.type === 'artist') ids = sel.artistTracks(s, ctx.id).map((t) => t.id);
    else if (ctx.type === 'album') ids = sel.albumTracks(s, ctx.id).map((t) => t.id);
    else ids = ctx.ids || [];
    return ids.map((id) => ({ key: id, track: s.tracks[id] })).filter((x) => x.track);
  }

  function canEdit() {
    return pid ? sel.canEdit(state(), pid) : player.isPlayingContext(ctx);
  }

  // ------------------------------------------------------------ rendering

  function renderHeading() {
    const s = state();
    titleEl.textContent = describe(s, ctx).title;
    subtitleBtn.replaceChildren();
    subtitleBtn.disabled = !isShared();
    if (pid && isShared()) {
      const p = s.playlists[pid];
      const live = collab.liveListeners(pid);
      if (collab.inSession(pid)) {
        subtitleBtn.append(liveDot(), live.length ? `Listening together, ${plural(live.length + 1, 'person', 'people')}` : 'Listening together');
      } else if (live.length) {
        subtitleBtn.append(`${plural(p.memberIds.length, 'member')}, ${live.length} listening`);
      } else {
        subtitleBtn.append(plural(p.memberIds.length, 'member'));
      }
      subtitleBtn.setAttribute('aria-label', `${subtitleBtn.textContent}. Show members`);
    } else {
      subtitleBtn.append(describe(s, ctx).kicker);
      subtitleBtn.removeAttribute('aria-label');
    }
  }

  function renderActions() {
    if (!pid) return;
    const s = state();
    const p = s.playlists[pid];
    if (!p) return;
    const chat = p.groupId ? s.chats[p.groupId] : null;
    chatBtn.hidden = !chat;
    chatBadge.hidden = !chat?.unread;
    chatBadge.textContent = chat?.unread ? String(chat.unread) : '';
    chatBtn.setAttribute('aria-label', chat?.unread ? `Group chat, ${plural(chat.unread, 'unread message')}` : 'Group chat');
    const shared = p.memberIds.length > 1;
    modeBtn.hidden = !shared;
    const together = p.listenMode === 'together';
    modeBtn.replaceChildren(icon(together ? 'headphones' : 'person', 18), h('span', { class: 'pill-btn__label' }, together ? 'Together' : 'On my own'));
    modeBtn.setAttribute('aria-label', `Listening mode: ${together ? 'together' : 'on my own'}. Change`);
    modeBtn.classList.toggle('is-on', together && collab.inSession(pid));
  }

  function renderStage() {
    const s = state();
    const active = isActive();
    stage.classList.toggle('is-active', active);
    stage.classList.toggle('is-idle', !active);
    renderHeading();
    if (active) {
      const track = s.tracks[s.player.trackId];
      const art = sel.trackArt(s, track);
      setCover(art, `t:${track.id}`);
      setPalette(art);
      trackTitle.textContent = track.title;
      let by = '';
      if (isShared()) {
        const item = s.playlists[pid]?.items.find((i) => i.id === s.player.key);
        const u = item && s.users[item.addedBy];
        if (u) by = u.id === s.meId ? ', added by you' : `, added by ${firstName(u.name)}`;
      }
      trackSub.textContent = `${s.artists[track.artistId]?.name || 'Unknown artist'}${by}`;
      const playing = Boolean(s.player.playing);
      playBtn.replaceChildren(icon(playing ? 'pause' : 'play', 34));
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      stage.classList.toggle('is-playing', playing);
      if (!seek.scrubbing) seek.set(player.position, player.duration);
      if (track.id !== lastTrackId) {
        lastTrackId = track.id;
        if (visible) announce(`Now playing ${track.title} by ${s.artists[track.artistId]?.name || 'Unknown artist'}`);
      }
    } else {
      const art = idleArt(s, ctx);
      setCover(art, `idle:${JSON.stringify(art?.hues)}:${art?.emoji || ''}`);
      setPalette(art);
      stage.classList.remove('is-playing');
      renderIdle(s);
    }
    syncLoops();
  }

  function renderIdle(s) {
    const items = contextItems(s);
    const live = pid ? collab.liveListeners(pid).map((id) => s.users[id]).filter(Boolean) : [];
    idleLive.hidden = !live.length;
    idleLive.replaceChildren(...(live.length ? [liveDot(), `${joinNames(live.map((u) => firstName(u.name)))} ${live.length === 1 ? 'is' : 'are'} listening now`] : []));

    const key = `${items.length > 0}:${isShared()}:${live.length > 0}:${canEdit()}`;
    if (key === ctaKey) return;
    ctaKey = key;
    let ctas;
    if (!items.length) {
      ctas = [canEdit() && pid ? button('Add songs', { icon: 'plus', className: 'btn--on-stage', onClick: () => openAddMusic(app, { playlistId: pid }) }) : null];
    } else if (isShared() && live.length) {
      ctas = [
        button('Listen together', { icon: 'headphones', className: 'btn--on-stage', onClick: () => joinTogether(app, pid) }),
        button('Play on my own', { variant: 'ghost', className: 'btn--on-stage', onClick: playSolo }),
      ];
    } else {
      ctas = [
        button('Play', { icon: 'play', className: 'btn--on-stage', onClick: () => player.playContext(ctx, null) }),
        button('Shuffle', { icon: 'shuffle', variant: 'ghost', className: 'btn--on-stage', onClick: () => player.playContext(ctx, null, { shuffle: true }) }),
      ];
    }
    idleCta.replaceChildren(...ctas.filter(Boolean));
  }

  function playSolo() {
    actions.setListenMode(pid, 'solo');
    player.playContext(ctx, null);
    toast({ iconName: 'person', title: 'Listening on your own', text: 'Others won’t follow your playback. Rejoin any time.' });
  }

  function renderList() {
    const s = state();
    if (pid && !s.playlists[pid]) return;
    const items = contextItems(s);
    const shared = isShared();
    const editable = canEdit();
    const mode = `${editable}:${shared}`;
    if (mode !== lastListMode) {
      list.replaceChildren();
      lastListMode = mode;
    }
    const total = items.reduce((sum, x) => sum + (x.track.duration || 0), 0);
    listTitle.textContent = items.length ? `${plural(items.length, 'song')}, ${formatTotal(total)}` : 'No songs yet';
    addSongsBtn.hidden = !(pid && editable);
    reconcile(list, items, {
      key: (x) => x.key,
      create: (x) =>
        trackRow(app, x.track, {
          key: x.key,
          addedBy: shared ? s.users[x.item.addedBy] : null,
          handle: editable,
          menu: true,
          onMenu: (anchor) => openTrackMenu(app, anchor, { trackId: x.track.id, playlistId: pid, itemId: pid ? x.key : null }),
          onPlay: () => playKey(x.key),
        }),
      animate: visible,
    });
    emptyBox.hidden = items.length > 0;
    if (!items.length) {
      emptyBox.replaceChildren(
        emptyState({
          title: 'No songs yet',
          text: shared ? 'Add the first song. Everyone in the playlist can add more.' : 'Add songs from your Music, chats, Saved Messages or your phone.',
          action: pid && editable ? button('Add songs', { icon: 'plus', onClick: () => openAddMusic(app, { playlistId: pid }) }) : null,
        }),
      );
    }
    mark();
  }

  function mark() {
    const p = state().player;
    markPlaying(list, player.isPlayingContext(ctx) ? p?.key : null, p?.playing);
  }

  function playKey(key) {
    if (player.isPlayingContext(ctx)) {
      if (player.key === key) player.toggle();
      else player.jumpTo(key);
      return;
    }
    player.playContext(ctx, key);
  }

  function renderBubbles() {
    if (!pid) return;
    const s = state();
    const p = s.playlists[pid];
    if (!p) return;
    const live = new Set(collab.liveListeners(pid));
    const others = p.memberIds.filter((id) => id !== s.meId).map((id) => s.users[id]).filter(Boolean);
    bubbles.setMembers(
      others.map((u) => {
        const added = p.items.filter((i) => i.addedBy === u.id).length;
        const isLive = live.has(u.id);
        return {
          user: u,
          live: isLive,
          label: `${u.name}${isLive ? ', listening now' : ''}${added ? `, added ${plural(added, 'song')}` : ''}`,
          tip: () => `${firstName(u.name)}${isLive ? ' is listening' : ''}${added ? `${isLive ? ',' : ''} added ${plural(added, 'song')}` : isLive ? '' : ' hasn’t added songs yet'}`,
        };
      }),
    );
  }

  function syncLoops() {
    const playing = isActive() && Boolean(state().player?.playing);
    if (visible && playing && !stopProgress) {
      stopProgress = onFrame(() => {
        if (!seek.scrubbing) seek.set(player.position, player.duration);
      });
    } else if ((!visible || !playing) && stopProgress) {
      stopProgress();
      stopProgress = null;
    }
    if (visible && playing) viz.start();
    else {
      viz.stop();
      if (visible) viz.paint();
    }
  }

  // ------------------------------------------------------------ reactions

  function toggleReactions(force) {
    const open = force ?? reactionBar.hidden;
    reactionBar.hidden = !open;
    reactBtn.setAttribute('aria-expanded', String(open));
    if (open) reactionBar.querySelector('button')?.focus({ preventScroll: true });
  }

  function sendReaction(emoji) {
    toggleReactions(false);
    reactBtn.focus({ preventScroll: true });
    if (pid) collab.react(pid, emoji);
    else {
      const r = localRect(reactBtn, stage);
      bubbles.burst(emoji, r.x + r.width / 2, r.y);
    }
  }

  reactionBar.addEventListener('keydown', (e) => {
    const btns = [...reactionBar.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.stopPropagation();
      toggleReactions(false);
      reactBtn.focus();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      btns[(i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length].focus();
    }
  });

  // ------------------------------------------------------------ wiring

  life.add(
    enableReorder(list, {
      scroller: listScroll,
      onMove: (from, to, key) => {
        if (pid) actions.moveItem(pid, key, to);
        else player.moveInQueue(from, to);
      },
      describe: (key) => {
        const s = state();
        const trackId = pid ? s.playlists[pid]?.items.find((i) => i.id === key)?.trackId : key;
        return s.tracks[trackId]?.title || 'Song';
      },
    }),
    store.watch((s) => s.player, () => {
      renderStage();
      renderActions();
      mark();
    }),
    collab.on('reaction', ({ pid: p, userId, emoji }) => {
      if (p !== pid || !visible) return;
      if (userId === state().meId) {
        const r = localRect(reactBtn, stage);
        bubbles.burst(emoji, r.x + r.width / 2, r.y);
      } else {
        bubbles.react(userId, emoji);
      }
    }),
    collab.on('remote-add', ({ pid: p, userId, trackId, itemId }) => {
      if (p !== pid || app.router.top() !== screen) return;
      const s = state();
      const u = s.users[userId];
      const t = s.tracks[trackId];
      if (!u || !t) return;
      toast({ leading: avatar(u, 30), title: `${firstName(u.name)} added a song`, text: `«${t.title}» by ${s.artists[t.artistId]?.name || 'Unknown artist'}` });
      requestAnimationFrame(() => {
        const row = list.querySelector(`.track-row[data-key="${CSS.escape(itemId || '')}"]`);
        if (!row) return;
        row.classList.add('is-new');
        revealIn(listScroll, row);
        setTimeout(() => row.classList.remove('is-new'), 2400);
      });
    }),
    collab.on('member-joined', ({ pid: p, userId }) => {
      if (p !== pid || app.router.top() !== screen) return;
      const u = state().users[userId];
      if (u) toast({ leading: avatar(u, 30), title: `${firstName(u.name)} joined`, text: `${firstName(u.name)} can add songs and listen with everyone.` });
    }),
    collab.on('remote-skip', ({ pid: p, userId }) => {
      if (p !== pid || app.router.top() !== screen) return;
      setTimeout(() => {
        const s = state();
        const u = s.users[userId];
        const t = s.tracks[s.player?.trackId];
        if (u && t) toast({ leading: avatar(u, 30), title: `${firstName(u.name)} skipped the song`, text: `Now playing «${t.title}» for everyone.` });
      }, 80);
    }),
  );

  if (pid) {
    life.add(
      store.watch((s) => s.playlists[pid], (p) => {
        if (!p) return;
        renderStage();
        renderActions();
        renderList();
        renderBubbles();
      }),
      store.watch((s) => s.sessions[pid], () => {
        renderStage();
        renderActions();
        renderBubbles();
      }),
      store.watch((s) => {
        const g = s.playlists[pid]?.groupId;
        return g ? s.chats[g]?.unread ?? 0 : -1;
      }, renderActions),
    );
  } else {
    life.add(store.watch((s) => s.player?.keys ?? null, renderList, arrayEqual));
  }

  const ro = new ResizeObserver(() => {
    if (!visible) return;
    measure();
    viz.resize();
    viz.paint();
    bubbles.relayout();
  });
  ro.observe(stage);
  life.add(() => ro.disconnect());

  const outside = (e) => {
    if (!reactionBar.hidden && !e.target.closest('.stage__react-wrap')) toggleReactions(false);
  };
  el.addEventListener('pointerdown', outside);

  renderStage();
  renderActions();
  renderList();

  const screen = {
    el,
    chrome: { nav: false, mini: false, status: 'light' },
    onShow() {
      visible = true;
      collab.setVisiblePlaylist(pid);
      requestAnimationFrame(() => {
        measure();
        viz.resize();
        renderBubbles();
        bubbles.start();
        syncLoops();
        renderStage();
      });
    },
    onHide() {
      visible = false;
      toggleReactions(false);
      if (pid) collab.setVisiblePlaylist(null);
      bubbles.stop();
      syncLoops();
    },
    destroy() {
      visible = false;
      bubbles.stop();
      viz.stop();
      stopProgress?.();
      life.dispose();
    },
  };
  return screen;
}
