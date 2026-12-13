// A Telegram chat. Groups linked to a playlist get the pinned player bar on
// top (Telegram's FragmentContextView), so you can hop between the chat and
// the player without interrupting playback. Channels show their music posts,
// which play right away and can be added to Music.

import { h, cx } from '../../core/dom.js';
import { icon } from '../icons.js';
import { sel } from '../../domain/library.js';
import { avatar, cover, iconButton, button } from '../components/common.js';
import { openMenu } from '../components/menu.js';
import { openSheet } from '../components/sheet.js';
import { toast } from '../components/toast.js';
import { joinTogether } from '../flows.js';
import { AVATAR_COLORS } from '../../domain/constants.js';
import { clockTime, dayLabel, formatTime, formatCount, plural, joinNames, firstName, normalize } from '../../core/format.js';
import { scope, liveDot } from './shared.js';

const REPLIES = ['turn it up!! 🔊', 'this one is so good', 'adding one more after this', 'omw, save me a spot 🕺', 'who picked this? love it', 'haha yes 🙌', 'next one is mine 😎'];

/** Play an audio message (and queue the chat's other music), like tapping a music file in Telegram. */
export function playChatAudio(app, chatId, msgId) {
  const s = app.store.get();
  const audioIds = sel.chatAudio(s, chatId).map((m) => m.id);
  const ids = app.actions.messageTracks(chatId, audioIds);
  const trackId = ids[audioIds.indexOf(msgId)];
  if (!trackId) return;
  if (app.player.trackId === trackId) {
    app.player.toggle();
    return;
  }
  app.player.playContext({ type: 'list', id: `chat:${chatId}`, ids, title: s.chats[chatId]?.title || 'Chat' }, trackId);
}

/** Telegram-style audio file row: round play button, title, performer, add to Music. */
export function audioCard(app, chatId, m) {
  const s = app.store.get();
  const inLibrary = sel.trackForMessage(s, chatId, m.id);
  const anyId = sel.anyTrackForMessage(s, chatId, m.id);
  const playing = Boolean(anyId && s.player?.trackId === anyId && s.player?.playing);
  return h(
    'div',
    { class: cx('msg-audio', playing && 'is-playing'), dataset: { msg: String(m.id) } },
    h(
      'button',
      { type: 'button', class: 'msg-audio__play ripple', 'aria-label': `${playing ? 'Pause' : 'Play'} ${m.audio.title}`, onclick: () => playChatAudio(app, chatId, m.id) },
      icon(playing ? 'pause' : 'play', 22),
    ),
    h(
      'span',
      { class: 'msg-audio__text' },
      h('span', { class: 'msg-audio__title' }, m.audio.title),
      h('span', { class: 'msg-audio__sub' }, `${m.audio.performer || 'Unknown artist'}, ${formatTime(m.audio.duration)}`),
    ),
    inLibrary
      ? h('span', { class: 'msg-audio__saved', role: 'img', 'aria-label': 'In your Music', title: 'In your Music' }, icon('check', 18))
      : iconButton(
          'plus',
          `Add ${m.audio.title} to Music`,
          () => {
            app.actions.importFromChat(chatId, [m.id]);
            toast({ iconName: 'music', title: 'Added to Music', text: `«${m.audio.title}» is in your library now.`, action: { label: 'View', onClick: () => app.router.switchTab('music') } });
          },
          { className: 'msg-audio__add', size: 20 },
        ),
  );
}

function chatSubtitle(s, chat) {
  if (chat.kind === 'channel') return `${formatCount(chat.subscribers || 0)} subscribers`;
  if (chat.kind === 'group') {
    if (chat.memberIds) {
      const online = chat.memberIds.filter((id) => s.users[id]?.status === 'online').length;
      return `${plural(chat.memberIds.length, 'member')}, ${online} online`;
    }
    return `${formatCount(chat.members || 0)} members`;
  }
  if (chat.kind === 'private') return s.users[chat.userId]?.status === 'online' ? 'online' : 'last seen recently';
  return '';
}

export function chatScreen(app, { id }) {
  const { store, player, actions, collab } = app;
  const life = scope();
  const timers = new Set();
  let typingUser = null;

  const chat = () => store.get().chats[id];
  const linkedPid = () => chat()?.playlistId || null;

  // ------------------------------------------------------------ header

  const subtitleEl = h('p', { class: 'chat-head__sub' });
  const headTitle = h('h1', { class: 'chat-head__title' });
  const headAvatar = h('span', { class: 'chat-head__avatar' });
  const header = h(
    'header',
    { class: 'appbar chat-head' },
    iconButton('back', 'Back', () => app.router.pop(), { className: 'appbar__back' }),
    headAvatar,
    h('div', { class: 'chat-head__titles' }, headTitle, subtitleEl),
    iconButton('more', 'Chat options', (e) => openChatMenu(e.currentTarget), { className: 'chat-head__more' }),
  );

  // ------------------------------------------------------------ pinned player

  const pinToggle = h('button', { type: 'button', class: 'pinned-player__toggle ripple', onclick: () => pinPrimary() });
  const pinTitle = h('span', { class: 'pinned-player__title' });
  const pinSub = h('span', { class: 'pinned-player__sub' });
  const pinAction = h('button', { type: 'button', class: 'pinned-player__action ripple', onclick: () => pinSecondary() });
  const pinned = h(
    'div',
    { class: 'pinned-player', role: 'region', 'aria-label': 'Linked playlist' },
    pinToggle,
    h('button', { type: 'button', class: 'pinned-player__body', onclick: () => app.openPlaylist(linkedPid()) }, h('span', { class: 'pinned-player__icon', 'aria-hidden': 'true' }, icon('music', 16)), h('span', { class: 'pinned-player__text' }, pinTitle, pinSub)),
    pinAction,
  );

  // ------------------------------------------------------------ messages

  const list = h('ol', { class: 'msgs', 'aria-label': 'Messages' });
  const scroller = h('div', { class: 'chat__scroll' }, list);

  // ------------------------------------------------------------ composer

  const input = h('input', {
    class: 'composer__input',
    placeholder: 'Message',
    'aria-label': 'Message',
    autocomplete: 'off',
    enterkeyhint: 'send',
    oninput: () => syncSend(),
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    },
  });
  const sendBtn = iconButton('send', 'Send', () => send(), { className: 'composer__send' });
  const micBtn = iconButton('mic', 'Record a voice message', () => toast({ iconName: 'info', text: 'Voice messages are not part of this prototype.' }), { className: 'composer__btn' });
  const composer = h(
    'div',
    { class: 'composer' },
    h('div', { class: 'composer__field' }, iconButton('smile', 'Emoji', () => insertEmoji(), { className: 'composer__btn' }), input, iconButton('attach', 'Share a song from Music', () => shareSong(), { className: 'composer__btn' })),
    sendBtn,
    micBtn,
  );
  const channelBar = h(
    'div',
    { class: 'channel-bar' },
    button('Add music from this channel', { icon: 'music', variant: 'text', onClick: () => app.router.push('track-picker', { source: id }) }),
  );

  const el = h('section', { class: 'chat' }, header, pinned, scroller, composer, channelBar);

  // ------------------------------------------------------------ render

  function renderHeader() {
    const s = store.get();
    const c = chat();
    if (!c) return;
    headTitle.textContent = c.kind === 'saved' ? 'Saved Messages' : c.title;
    headAvatar.replaceChildren(c.kind === 'private' ? avatar(s.users[c.userId], 40) : avatar(c, 40));
    if (typingUser) {
      subtitleEl.textContent = `${firstName(s.users[typingUser]?.name)} is typing…`;
      subtitleEl.classList.add('is-typing');
    } else {
      subtitleEl.textContent = chatSubtitle(s, c);
      subtitleEl.classList.remove('is-typing');
    }
    composer.hidden = c.kind === 'channel';
    channelBar.hidden = c.kind !== 'channel';
  }

  function renderPinned() {
    const pid = linkedPid();
    const s = store.get();
    const p = pid ? s.playlists[pid] : null;
    pinned.hidden = !p;
    if (!p) return;
    const ctx = { type: 'playlist', id: pid };
    const here = player.isPlayingContext(ctx) && s.player?.trackId;
    const live = collab.liveListeners(pid).map((uid) => s.users[uid]).filter(Boolean);
    pinned.classList.toggle('is-live', Boolean(here && collab.inSession(pid)) || (!here && live.length > 0));
    if (here) {
      const t = s.tracks[s.player.trackId];
      const playing = Boolean(s.player.playing);
      pinToggle.replaceChildren(icon(playing ? 'pause' : 'play', 22));
      pinToggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      pinTitle.textContent = t?.title || p.title;
      pinSub.replaceChildren(...(collab.inSession(pid) ? [liveDot(), `${p.title}, listening together`] : [`${s.artists[t?.artistId]?.name || ''}, ${p.title}`]));
      pinAction.replaceChildren(icon('open', 20));
      pinAction.setAttribute('aria-label', 'Open player');
      pinAction.className = 'pinned-player__action pinned-player__action--icon ripple';
    } else {
      pinToggle.replaceChildren(icon('play', 22));
      pinToggle.setAttribute('aria-label', live.length ? `Listen together to ${p.title}` : `Play ${p.title}`);
      pinTitle.textContent = p.title;
      pinSub.replaceChildren(
        ...(live.length ? [liveDot(), `${joinNames(live.map((u) => firstName(u.name)))} ${live.length === 1 ? 'is' : 'are'} listening`] : [`Playlist, ${plural(p.items.length, 'song')}`]),
      );
      pinAction.textContent = live.length ? 'Join' : 'Open';
      pinAction.setAttribute('aria-label', live.length ? `Join ${p.title} and listen together` : `Open ${p.title}`);
      pinAction.className = 'pinned-player__action ripple';
    }
  }

  function pinPrimary() {
    const pid = linkedPid();
    if (!pid) return;
    if (player.isPlayingContext({ type: 'playlist', id: pid }) && store.get().player?.trackId) player.toggle();
    else if (collab.liveListeners(pid).length) joinTogether(app, pid);
    else player.playContext({ type: 'playlist', id: pid }, null);
  }

  async function pinSecondary() {
    const pid = linkedPid();
    if (!pid) return;
    const here = player.isPlayingContext({ type: 'playlist', id: pid }) && store.get().player?.trackId;
    if (!here && collab.liveListeners(pid).length) {
      app.openPlaylist(pid);
      await joinTogether(app, pid);
      return;
    }
    app.openPlaylist(pid);
  }

  function nameColor(user) {
    const [a1, a2] = AVATAR_COLORS[(user?.color ?? 5) % AVATAR_COLORS.length];
    return { '--name-l': a2, '--name-d': a1 };
  }

  function timeEl(s, m, outgoing) {
    return h('span', { class: 'msg__time' }, clockTime(m.date), outgoing ? icon('check', 14, { className: 'msg__check' }) : null);
  }

  function trackCard(s, m) {
    const t = s.tracks[m.trackId];
    if (!t) return null;
    const pid = linkedPid();
    const p = pid ? s.playlists[pid] : null;
    const inPlaylist = p && p.items.some((i) => i.trackId === t.id);
    const playing = s.player?.trackId === t.id && s.player?.playing;
    return h(
      'div',
      { class: cx('msg-track', playing && 'is-playing') },
      h(
        'button',
        { type: 'button', class: 'msg-track__play ripple', 'aria-label': `${playing ? 'Pause' : 'Play'} ${t.title}`, onclick: () => playTrack(t.id) },
        cover(sel.trackArt(s, t), 48, { radius: 10 }),
        h('span', { class: 'msg-track__icon', 'aria-hidden': 'true' }, icon(playing ? 'pause' : 'play', 18)),
      ),
      h('span', { class: 'msg-track__text' }, h('span', { class: 'msg-track__title' }, t.title), h('span', { class: 'msg-track__sub' }, `${s.artists[t.artistId]?.name || 'Unknown artist'}, ${formatTime(t.duration)}`)),
      p
        ? inPlaylist
          ? h('span', { class: 'msg-track__state' }, icon('check', 16), 'In playlist')
          : button('Add', {
              size: 'sm',
              variant: 'tonal',
              ariaLabel: `Add ${t.title} to ${p.title}`,
              onClick: () => {
                actions.addToPlaylist(pid, [t.id]);
                toast({ iconName: 'check', text: `Added «${t.title}» to ${p.title}` });
              },
            })
        : null,
    );
  }

  function playTrack(trackId) {
    if (player.trackId === trackId) {
      player.toggle();
      return;
    }
    const s = store.get();
    const ids = [...new Set((s.messages[id] || []).filter((m) => m.kind === 'track' && s.tracks[m.trackId]).map((m) => m.trackId))];
    player.playContext({ type: 'list', id: `chat:${id}:tracks`, ids, title: chat()?.title }, trackId);
  }

  function messagesFor(s, c) {
    const msgs = s.messages[id];
    if (msgs?.length) return msgs;
    if (c.kind === 'private' && c.preview) return [{ id: 1, kind: 'text', from: c.userId, text: c.preview, date: c.previewAt || Date.now() }];
    return [];
  }

  function renderMessages() {
    const s = store.get();
    const c = chat();
    if (!c) return;
    const atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
    const msgs = messagesFor(s, c);
    const out = [];
    let lastDay = null;
    msgs.forEach((m, i) => {
      const day = dayLabel(m.date);
      if (day !== lastDay) {
        out.push(h('li', { class: 'msg-date' }, h('span', null, day)));
        lastDay = day;
      }
      out.push(messageEl(s, c, m, msgs[i - 1], msgs[i + 1]));
    });
    if (!out.length) out.push(h('li', { class: 'msg-service msg-service--empty' }, h('span', null, 'No messages here yet')));
    list.replaceChildren(...out);
    if (atBottom) scroller.scrollTop = scroller.scrollHeight;
  }

  function messageEl(s, c, m, prev, next) {
    if (m.kind === 'service') return h('li', { class: 'msg-service' }, h('span', null, m.text));
    const isChannel = c.kind === 'channel';
    const outgoing = !isChannel && (m.from === s.meId || c.kind === 'saved');
    const group = c.kind === 'group';
    const user = m.from ? s.users[m.from] : null;
    const same = (a, b) => a && b && a.kind !== 'service' && b.kind !== 'service' && a.from === b.from;
    const firstInRun = !same(prev, m);
    const lastInRun = !same(m, next);
    const showName = group && !outgoing && firstInRun && user;
    const media = m.kind === 'track' || m.kind === 'audio';
    const body = [];
    if (isChannel && firstInRun) body.push(h('span', { class: 'msg__name msg__name--channel' }, c.title));
    if (showName) body.push(h('span', { class: 'msg__name', style: nameColor(user) }, user.name));
    if (m.kind === 'audio') body.push(audioCard(app, id, m));
    if (m.kind === 'track') body.push(trackCard(s, m));
    if (m.text) body.push(h('p', { class: 'msg__text' }, m.text, timeEl(s, m, outgoing)));
    else body.push(h('div', { class: 'msg__meta' }, timeEl(s, m, outgoing)));
    return h(
      'li',
      { class: cx('msg', outgoing ? 'msg--out' : 'msg--in', lastInRun && 'msg--tail', group && !outgoing && 'msg--group') },
      group && !outgoing ? h('span', { class: 'msg__avatar' }, lastInRun && user ? avatar(user, 34) : null) : null,
      h('div', { class: cx('msg__bubble', media && 'msg__bubble--media') }, body),
    );
  }

  // ------------------------------------------------------------ actions

  function syncSend() {
    const has = Boolean(input.value.trim());
    sendBtn.hidden = !has;
    micBtn.hidden = has;
  }

  function send() {
    const text = input.value.trim();
    if (!text) return;
    actions.sendMessage(id, { kind: 'text', text });
    input.value = '';
    syncSend();
    scroller.scrollTop = scroller.scrollHeight;
    scheduleReply();
  }

  function insertEmoji() {
    input.value += '🎶';
    syncSend();
    input.focus();
  }

  function later(fn, ms) {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  }

  function scheduleReply() {
    const s = store.get();
    const c = chat();
    let candidates = [];
    if (c.kind === 'group' && c.memberIds) candidates = c.memberIds.filter((u) => u !== s.meId && s.users[u]);
    else if (c.kind === 'private') candidates = [c.userId];
    if (!candidates.length) return;
    const who = candidates[Math.floor(Math.random() * candidates.length)];
    later(() => {
      typingUser = who;
      renderHeader();
    }, 700);
    later(() => {
      typingUser = null;
      actions.sendMessage(id, { kind: 'text', from: who, text: REPLIES[Math.floor(Math.random() * REPLIES.length)] });
      renderHeader();
    }, 2400);
  }

  function shareSong() {
    const s = store.get();
    let query = '';
    const tracks = sel.libraryTracks(s);
    const listEl = h('ul', { class: 'sheet-list' });
    const search = h('input', {
      class: 'search-field__input',
      type: 'search',
      placeholder: 'Search your Music',
      'aria-label': 'Search your Music',
      autocomplete: 'off',
      oninput: (e) => {
        query = normalize(e.target.value);
        paint();
      },
    });
    let sheetApi = null;
    function paint() {
      const shown = tracks.filter((t) => !query || normalize(`${t.title} ${s.artists[t.artistId]?.name}`).includes(query));
      listEl.replaceChildren(
        ...shown.slice(0, 40).map((t) =>
          h(
            'li',
            null,
            h(
              'button',
              {
                type: 'button',
                class: 'cell ripple',
                onclick: () => {
                  sheetApi?.close('pick');
                  actions.sendMessage(id, { kind: 'track', trackId: t.id, text: '' });
                  requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight));
                },
              },
              h('span', { class: 'cell__leading' }, cover(sel.trackArt(s, t), 42, { radius: 10 })),
              h('span', { class: 'cell__body' }, h('span', { class: 'cell__title' }, t.title), h('span', { class: 'cell__subtitle' }, `${s.artists[t.artistId]?.name || ''}, ${formatTime(t.duration)}`)),
            ),
          ),
        ),
      );
    }
    paint();
    sheetApi = openSheet({
      title: 'Share a song',
      subtitle: linkedPid() ? 'Members can add it to the playlist from the chat.' : null,
      className: 'sheet--tall',
      body: h('div', { class: 'picker' }, h('label', { class: 'search-field' }, icon('search', 20), search), listEl),
    });
  }

  function openChatMenu(anchor) {
    const s = store.get();
    const c = chat();
    const pid = linkedPid();
    const hasMusic = sel.chatAudio(s, id).length > 0;
    openMenu(
      anchor,
      [
        pid && { icon: 'music', label: `Open ${s.playlists[pid]?.title}`, onClick: () => app.openPlaylist(pid) },
        hasMusic && { icon: 'music', label: 'Music in this chat', onClick: () => app.router.push('track-picker', { source: id }) },
        c.kind !== 'saved' && { icon: 'bell', label: 'Mute notifications', onClick: () => toast({ iconName: 'bell', text: 'Notifications are not part of this prototype.' }) },
      ].filter(Boolean),
      { label: 'Chat options' },
    );
  }

  // ------------------------------------------------------------ wiring

  renderHeader();
  renderPinned();
  renderMessages();
  syncSend();

  life.add(
    store.watch((s) => s.messages[id], renderMessages),
    store.watch((s) => s.chats[id], () => {
      renderHeader();
      renderPinned();
    }),
    store.watch((s) => `${s.player?.trackId}:${s.player?.playing}:${s.player?.context?.id}`, () => {
      renderPinned();
      renderMessages();
    }),
    store.watch((s) => s.libraryIds, renderMessages),
    store.watch((s) => (linkedPid() ? s.playlists[linkedPid()] : null), () => {
      renderPinned();
      renderMessages();
    }),
    store.watch((s) => (linkedPid() ? s.sessions[linkedPid()] : null), renderPinned),
  );

  return {
    el,
    chrome: { nav: false, mini: !linkedPid() },
    onShow() {
      actions.markRead(id);
      requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight));
    },
    destroy() {
      timers.forEach(clearTimeout);
      life.dispose();
    },
  };
}
