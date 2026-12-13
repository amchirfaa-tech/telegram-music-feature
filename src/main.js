// Bootstrap: state, audio, playback, collaboration, navigation and chrome.
//
// URL options (handy for the demo video):
//   ?reset            start from the mock data again
//   ?theme=dark       day / night
//   ?nav=before       today's navigation (Settings tab) for Before / After
//   ?tab=chats        first tab to open
//   ?open=pl_party    open a playlist on start

import { createStore } from './core/store.js';
import { createRouter } from './core/router.js';
import { loadState, persistOnChange, clearState } from './core/persist.js';
import { blobUrl, clearBlobs } from './core/idb.js';
import { Emitter } from './core/emitter.js';
import { h, installRipple, nextFrame } from './core/dom.js';
import { AudioEngine } from './audio/engine.js';
import { createSeedState } from './domain/seed.js';
import { sel, createActions } from './domain/library.js';
import { createPlayer, sameContext } from './domain/player.js';
import { createCollab } from './domain/collab.js';
import { icon } from './ui/icons.js';
import { createBottomNav } from './ui/components/bottom-nav.js';
import { createMiniPlayer } from './ui/components/mini-player.js';
import { closeTopSheet, hasOpenSheet, closeAllSheets } from './ui/components/sheet.js';
import { closeMenu } from './ui/components/menu.js';
import { toast } from './ui/components/toast.js';
import * as flows from './ui/flows.js';
import { musicScreen } from './ui/screens/music.js';
import { searchScreen } from './ui/screens/search.js';
import { artistScreen, albumScreen } from './ui/screens/collection.js';
import { playerScreen } from './ui/screens/player.js';
import { sourceChatsScreen, trackPickerScreen } from './ui/screens/pickers.js';
import { createPlaylistScreen } from './ui/screens/create-playlist.js';
import { chatScreen } from './ui/screens/chat.js';
import { chatsScreen, newsScreen } from './ui/screens/chats.js';
import { profileScreen, settingsScreen, musicSettingsScreen } from './ui/screens/profile.js';
import { createPresenter } from './presenter/panel.js';

const DEVICE = { width: 412, height: 892, bezel: 12 };

const params = new URLSearchParams(location.search);
if (params.has('reset')) {
  clearState();
  clearBlobs().catch(() => {});
  params.delete('reset');
  history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
}

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
const initial = loadState() || createSeedState(Date.now(), { theme: prefersDark ? 'dark' : 'light' });
if (params.get('theme') === 'dark' || params.get('theme') === 'light') initial.ui = { ...initial.ui, theme: params.get('theme') };
if (params.get('nav') === 'before' || params.get('nav') === 'after') initial.ui = { ...initial.ui, navMode: params.get('nav') };

// ------------------------------------------------------------------ core

const store = createStore(initial);
persistOnChange(store);
const engine = new AudioEngine({ resolveFileUrl: (track) => (track.file?.key ? blobUrl(track.file.key) : null) });
const player = createPlayer({ store, engine });
const actions = createActions(store);
const collab = createCollab({ store, player, actions });
const bus = new Emitter();

const app = { store, sel, actions, engine, player, collab, bus, flows };

const appEl = document.getElementById('app');
const screensEl = document.getElementById('screens');
const chromeEl = document.getElementById('chrome');

app.router = createRouter({
  host: screensEl,
  app,
  roots: { news: 'news', chats: 'chats', music: 'music', profile: 'profile', settings: 'settings' },
  registry: {
    news: newsScreen,
    chats: chatsScreen,
    music: musicScreen,
    profile: profileScreen,
    settings: settingsScreen,
    search: searchScreen,
    artist: artistScreen,
    album: albumScreen,
    player: playerScreen,
    'source-chats': sourceChatsScreen,
    'track-picker': trackPickerScreen,
    'create-playlist': createPlaylistScreen,
    chat: chatScreen,
    'settings-music': musicSettingsScreen,
  },
});

/** Open the split player for a queue, reusing it if it is already in this tab's stack. */
function openContext(ctx) {
  const existing = app.router.find((sc) => sc.name === 'player' && sameContext(sc.params.context, ctx));
  if (existing) {
    if (app.router.top() !== existing) app.router.popTo(existing);
    return existing;
  }
  return app.router.push('player', { context: ctx });
}

app.openPlaylist = (pid) => {
  if (!pid || !store.get().playlists[pid]) return null;
  closeAllSheets();
  return openContext({ type: 'playlist', id: pid });
};

app.openPlayer = () => {
  if (!player.context) return null;
  closeAllSheets();
  return openContext(player.context);
};

/** Player ⇄ group chat without interrupting playback (and without growing the stack). */
app.openGroupChat = (pid) => {
  const chatId = store.get().playlists[pid]?.groupId;
  if (!chatId) return null;
  closeAllSheets();
  const existing = app.router.find((sc) => sc.name === 'chat' && sc.params.id === chatId);
  if (existing) {
    if (app.router.top() !== existing) app.router.popTo(existing);
    return existing;
  }
  return app.router.push('chat', { id: chatId });
};

app.highlightTracks = (ids) => bus.emit('highlight-tracks', ids);

// ------------------------------------------------------------------ chrome

const nav = createBottomNav(app);
const mini = createMiniPlayer(app);
const hint = h(
  'div',
  { class: 'nav-hint', role: 'status' },
  icon('settings', 18),
  h('span', { class: 'nav-hint__text' }, 'Settings moved to Profile'),
  h('button', { type: 'button', class: 'nav-hint__close', 'aria-label': 'Dismiss', onclick: () => actions.setUi('seenSettingsHint', true) }, icon('close', 16)),
);
chromeEl.append(mini.el, hint, nav.el);

function applyChrome() {
  const top = app.router.top();
  const c = top?.chrome || {};
  const hasTrack = Boolean(store.get().player?.trackId);
  const navHidden = c.nav === false;
  const miniHidden = c.mini === false || !hasTrack;
  appEl.classList.toggle('nav-hidden', navHidden);
  appEl.classList.toggle('mini-hidden', miniHidden);
  appEl.classList.toggle('status-light', c.status === 'light');
  // Tucked-away chrome is invisible, so keep it out of the tab order and the accessibility tree too.
  nav.el.inert = navHidden;
  mini.el.inert = miniHidden;
  hint.inert = navHidden;
}

let hintTimer = 0;
function updateHint() {
  const s = store.get();
  const show = s.ui.navMode === 'after' && !s.ui.seenSettingsHint;
  hint.hidden = !show;
  clearTimeout(hintTimer);
  if (show) hintTimer = setTimeout(() => actions.setUi('seenSettingsHint', true), 12000);
}

app.router.on('change', ({ tab }) => {
  applyChrome();
  if (tab === 'profile' && !store.get().ui.seenSettingsHint) actions.setUi('seenSettingsHint', true);
});
store.watch((s) => Boolean(s.player?.trackId), applyChrome);
store.watch((s) => s.ui.seenSettingsHint, updateHint);

// ------------------------------------------------------------------ theme & navigation mode

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#F1F2F6');
}
applyTheme(store.get().ui.theme);
store.watch((s) => s.ui.theme, applyTheme);

store.watch((s) => s.ui.navMode, (mode) => {
  closeMenu();
  closeAllSheets();
  if (mode === 'before' && app.router.tab === 'music') app.router.switchTab('settings');
  else if (mode === 'after' && app.router.tab === 'settings') app.router.switchTab('music');
  updateHint();
  applyChrome();
});

engine.on('error', (err) => toast({ iconName: 'info', title: 'Can’t play this song', text: err?.message || 'The file could not be opened.' }));

// ------------------------------------------------------------------ input

installRipple(appEl);

// Create the audio context on the first gesture so later playback (presenter
// buttons, joining a session) is never blocked by autoplay rules.
document.addEventListener('pointerdown', () => engine.ensureContext(), { once: true, capture: true });

document.addEventListener('keydown', (e) => {
  const target = e.target instanceof Element ? e.target : document.body;
  const typing = target.closest('input, textarea, select, [contenteditable="true"]');
  if (e.key === 'Escape') {
    if (closeMenu() || closeTopSheet()) {
      e.preventDefault();
      return;
    }
    if (!typing && app.router.pop()) e.preventDefault();
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || hasOpenSheet()) return;
  const onControl = target.closest('button, a, [role="slider"], [role="tab"], [role="switch"], .track-row__handle');
  const key = e.key.toLowerCase();
  if (e.key === ' ' && !onControl) {
    if (player.context) {
      e.preventDefault();
      player.toggle();
    }
  } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !onControl && !target.closest('.pager, .shelf')) {
    if (player.context) {
      e.preventDefault();
      player.seekBy(e.key === 'ArrowLeft' ? -10 : 10);
    }
  } else if (key === 'n' && player.context) player.next();
  else if (key === 'p' && player.context) player.prev();
  else if (key === 't') actions.setUi('theme', store.get().ui.theme === 'dark' ? 'light' : 'dark');
  else if (key === 'b') actions.setUi('navMode', store.get().ui.navMode === 'after' ? 'before' : 'after');
});

// Android back / browser back: close the top layer or pop a screen first.
history.replaceState({ base: true }, '');
history.pushState({ guard: true }, '');
window.addEventListener('popstate', () => {
  const handled = closeMenu() || closeTopSheet() || app.router.pop();
  if (handled) history.pushState({ guard: true }, '');
  else history.back();
});

// ------------------------------------------------------------------ device frame

const holder = document.getElementById('device-holder');
const presenterEl = document.getElementById('presenter');

function fitDevice() {
  const compact = window.innerWidth < 640;
  document.documentElement.classList.toggle('is-compact', compact);
  if (compact) {
    holder.style.removeProperty('--scale');
    return;
  }
  const side = window.innerWidth >= 1040 ? presenterEl.offsetWidth + 40 : 0;
  const outerW = DEVICE.width + DEVICE.bezel * 2;
  const outerH = DEVICE.height + DEVICE.bezel * 2;
  const scale = Math.min(1, (window.innerHeight - 40) / outerH, (window.innerWidth - side - 40) / outerW);
  holder.style.setProperty('--scale', Math.max(0.4, scale).toFixed(4));
}
window.addEventListener('resize', fitDevice);
fitDevice();

const timeEl = document.getElementById('status-time');
function tick() {
  const d = new Date();
  timeEl.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
tick();
setInterval(tick, 15000);

// ------------------------------------------------------------------ start

createPresenter(app, presenterEl);
fitDevice();

const startTab = params.get('tab');
const s0 = store.get();
const roots = s0.ui.navMode === 'after' ? ['news', 'chats', 'music', 'profile'] : ['news', 'chats', 'settings', 'profile'];
app.router.switchTab(roots.includes(startTab) ? startTab : s0.ui.navMode === 'after' ? 'music' : 'chats');
updateHint();
applyChrome();

const open = params.get('open');
if (open && s0.playlists[open]) nextFrame().then(() => app.openPlaylist(open));

document.documentElement.classList.add('is-ready');

// Exposed for debugging in the console and for the browser tests.
window.__app = app;
