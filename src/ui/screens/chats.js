// Chats tab and News tab (kept simple: they frame the Music feature).

import { h, cx } from '../../core/dom.js';
import { sel } from '../../domain/library.js';
import { avatar } from '../components/common.js';
import { listTime, firstName, formatCount } from '../../core/format.js';
import { scope, liveDot } from './shared.js';
import { audioCard } from './chat.js';

function previewOf(app, s, chat) {
  const pid = chat.playlistId;
  if (pid && s.playlists[pid] && app.collab.liveListeners(pid).length) {
    const pos = app.collab.sessionPosition(pid);
    const item = pos && s.playlists[pid].items.find((i) => i.id === pos.key);
    const title = item && s.tracks[item.trackId]?.title;
    if (title) return { text: `Listening together: ${title}`, live: true, date: (s.messages[chat.id] || []).at(-1)?.date };
  }
  if (chat.kind === 'private') return { text: chat.preview || '', date: chat.previewAt };
  const msgs = s.messages[chat.id] || [];
  const last = msgs[msgs.length - 1];
  if (!last) return { text: '', date: null };
  const who = last.from === s.meId ? 'You' : firstName(s.users[last.from]?.name);
  const prefix = chat.kind === 'group' && last.from ? `${who}: ` : '';
  switch (last.kind) {
    case 'service':
      return { text: last.text, date: last.date, service: true };
    case 'track':
      return { text: `${prefix}🎵 ${s.tracks[last.trackId]?.title || 'Song'}`, date: last.date };
    case 'audio':
      return { text: `${prefix}🎵 ${last.audio.title}, ${last.audio.performer || 'Unknown artist'}`, date: last.date };
    default:
      return { text: `${prefix}${last.text}`, date: last.date };
  }
}

export function chatsScreen(app) {
  const { store } = app;
  const life = scope();
  const list = h('ul', { class: 'chat-list', 'aria-label': 'Chats' });
  const scroller = h('div', { class: 'screen__scroll' }, list);
  const el = h('section', { class: 'chats' }, h('header', { class: 'tab-header' }, h('h1', { class: 'tab-header__title' }, 'Chats')), scroller);

  function render() {
    const s = store.get();
    list.replaceChildren(
      ...s.chatOrder
        .map((id) => s.chats[id])
        .filter(Boolean)
        .map((chat) => {
          const p = previewOf(app, s, chat);
          const title = chat.kind === 'saved' ? 'Saved Messages' : chat.title;
          const who = chat.kind === 'private' ? s.users[chat.userId] : chat;
          return h(
            'li',
            null,
            h(
              'button',
              {
                type: 'button',
                class: 'chat-row ripple',
                onclick: () => app.router.push('chat', { id: chat.id }),
                'aria-label': `${title}${chat.unread ? `, ${chat.unread} unread` : ''}. ${p.text}`,
              },
              h('span', { class: 'chat-row__avatar' }, avatar(who, 54), chat.kind === 'private' && s.users[chat.userId]?.status === 'online' ? h('span', { class: 'chat-row__online', 'aria-hidden': 'true' }) : null),
              h(
                'span',
                { class: 'chat-row__body' },
                h('span', { class: 'chat-row__top' }, h('span', { class: 'chat-row__title' }, title), h('span', { class: 'chat-row__time' }, p.date ? listTime(p.date) : '')),
                h(
                  'span',
                  { class: 'chat-row__bottom' },
                  h('span', { class: cx('chat-row__preview', p.live && 'is-live', p.service && 'is-service') }, p.live ? liveDot() : null, p.text),
                  chat.unread ? h('span', { class: 'chat-row__badge', 'aria-hidden': 'true' }, String(chat.unread)) : null,
                ),
              ),
            ),
          );
        }),
    );
  }

  render();
  life.add(
    store.watch((s) => s.chats, render),
    store.watch((s) => s.messages, render),
    store.watch((s) => s.chatOrder, render),
    store.watch((s) => s.sessions, render),
  );
  return {
    el,
    chrome: { nav: true, mini: true },
    onReselect: () => scroller.scrollTo({ top: 0, behavior: 'smooth' }),
    destroy: life.dispose,
  };
}

// ---------------------------------------------------------------- News

const POSTS = [
  { chatId: 'ch_lofi', text: 'Fresh for rainy evenings. Tap a song to play it, or add it to your Music.', msgIds: [2, 4, 6], hoursAgo: 2 },
  { chatId: 'ch_afro', text: 'Weekend selection is out 🌍', msgIds: [2, 4], hoursAgo: 7 },
  { chatId: 'ch_synth', text: 'Night drive essentials 🌃', msgIds: [2, 5, 7], hoursAgo: 20 },
];

export function newsScreen(app) {
  const { store } = app;
  const life = scope();
  const feed = h('div', { class: 'news-feed' });
  const scroller = h('div', { class: 'screen__scroll' }, feed);
  const el = h('section', { class: 'news' }, h('header', { class: 'tab-header' }, h('h1', { class: 'tab-header__title' }, 'News')), scroller);

  function render() {
    const s = store.get();
    feed.replaceChildren(
      ...POSTS.map((post) => {
        const chat = s.chats[post.chatId];
        if (!chat) return null;
        const msgs = post.msgIds.map((mid) => sel.chatAudio(s, chat.id).find((m) => m.id === mid)).filter(Boolean);
        return h(
          'article',
          { class: 'post' },
          h(
            'header',
            { class: 'post__head' },
            avatar(chat, 40),
            h('span', { class: 'post__who' }, h('span', { class: 'post__title' }, chat.title), h('span', { class: 'post__meta' }, `${formatCount(chat.subscribers || 0)} subscribers`)),
            h('span', { class: 'post__time' }, `${post.hoursAgo} h`),
          ),
          h('p', { class: 'post__text' }, post.text),
          h('div', { class: 'post__audio' }, msgs.map((m) => audioCard(app, chat.id, m))),
          h('button', { type: 'button', class: 'post__open text-link', onclick: () => app.router.push('chat', { id: chat.id }) }, `Open ${chat.title}`),
        );
      }),
    );
  }

  render();
  life.add(store.watch((s) => s.libraryIds, render), store.watch((s) => `${s.player?.trackId}:${s.player?.playing}`, render));
  return { el, chrome: { nav: true, mini: true }, onReselect: () => scroller.scrollTo({ top: 0, behavior: 'smooth' }), destroy: life.dispose };
}
