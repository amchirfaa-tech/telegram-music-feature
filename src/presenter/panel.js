// Presenter panel (desktop only, outside the phone): theme, Before / After
// navigation, simulated activity from other members, shortcuts for the demo
// video, and a reset. Not part of the proposed Telegram UI.

import { h, cx } from '../core/dom.js';
import { toast } from '../ui/components/toast.js';
import { openAddMusic } from '../ui/flows.js';
import { closeAllSheets } from '../ui/components/sheet.js';
import { closeMenu } from '../ui/components/menu.js';

const PARTY = 'pl_party';

export function createPresenter(app, host) {
  const { store, actions, collab, router } = app;

  function segmented(label, options, get, set) {
    const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
    const paint = () => {
      group.replaceChildren(
        ...options.map((o) =>
          h(
            'button',
            {
              type: 'button',
              class: cx('segmented__opt', get() === o.id && 'is-selected'),
              role: 'radio',
              'aria-checked': String(get() === o.id),
              onclick: () => set(o.id),
            },
            o.label,
          ),
        ),
      );
    };
    paint();
    return { el: group, paint };
  }

  function pbtn(label, onClick, { title } = {}) {
    return h('button', { type: 'button', class: 'pbtn', onclick: onClick, title }, label);
  }

  /** Make sure "Today's Party" is on screen so the simulated activity is visible. */
  function ensureParty() {
    const top = router.top();
    if (top?.name === 'player' && top.params.context?.id === PARTY) return Promise.resolve(false);
    closeAllSheets();
    closeMenu();
    if (store.get().ui.navMode === 'after' && router.tab !== 'music') router.switchTab('music');
    app.openPlaylist(PARTY);
    return new Promise((resolve) => setTimeout(() => resolve(true), 480));
  }

  const theme = segmented('Theme', [{ id: 'light', label: 'Day' }, { id: 'dark', label: 'Night' }], () => store.get().ui.theme, (v) => actions.setUi('theme', v));
  const nav = segmented(
    'Navigation',
    [
      { id: 'before', label: 'Before' },
      { id: 'after', label: 'After' },
    ],
    () => store.get().ui.navMode,
    (v) => actions.setUi('navMode', v),
  );
  store.watch((s) => s.ui.theme, theme.paint);
  store.watch((s) => s.ui.navMode, nav.paint);

  const ambient = h('input', {
    type: 'checkbox',
    checked: collab.ambient,
    onchange: (e) => collab.setAmbient(e.target.checked),
  });

  const shortcuts = [
    ['Space', 'Play or pause'],
    ['← →', 'Seek 10 seconds'],
    ['N, P', 'Next or previous song'],
    ['T', 'Day or night theme'],
    ['B', 'Before or after navigation'],
    ['Esc', 'Back'],
  ];

  host.replaceChildren(
    h(
      'div',
      { class: 'presenter__inner' },
      h('h2', { class: 'presenter__title' }, 'Music for Telegram'),
      h('p', { class: 'presenter__note' }, 'Concept prototype for a design contest entry. Not an official Telegram app. All people, songs and channels are fictional; songs are generated live in your browser.'),

      h('section', { class: 'presenter__group' }, h('h3', { class: 'presenter__label' }, 'Theme'), theme.el),
      h(
        'section',
        { class: 'presenter__group' },
        h('h3', { class: 'presenter__label' }, 'Bottom navigation'),
        nav.el,
        h('p', { class: 'presenter__hint' }, 'Before: today’s Settings tab. After: Music takes its place and Settings moves into Profile.'),
      ),
      h(
        'section',
        { class: 'presenter__group' },
        h('h3', { class: 'presenter__label' }, 'Others in Today’s Party'),
        h(
          'div',
          { class: 'presenter__grid' },
          pbtn('Add a song', async () => {
            await ensureParty();
            if (!collab.simulate.memberAddsSong(PARTY)) toast({ iconName: 'info', text: 'Everything in the library is already in the playlist.' });
          }),
          pbtn('React', async () => {
            await ensureParty();
            if (!collab.simulate.reaction(PARTY)) toast({ iconName: 'info', text: 'Nobody else is listening right now.' });
          }),
          pbtn('New member joins', async () => {
            await ensureParty();
            if (!collab.simulate.memberJoins(PARTY)) toast({ iconName: 'info', text: 'All contacts are already members.' });
          }),
          pbtn('Skip the song', async () => {
            await ensureParty();
            if (!collab.simulate.memberSkips(PARTY)) toast({ iconName: 'headphones', text: 'Join Listening Together first, then others can skip for everyone.' });
          }),
        ),
        h('label', { class: 'presenter__check' }, ambient, h('span', null, 'Ambient reactions while listening together')),
      ),
      h(
        'section',
        { class: 'presenter__group' },
        h('h3', { class: 'presenter__label' }, 'Jump to'),
        h(
          'div',
          { class: 'presenter__grid' },
          pbtn('Music tab', () => {
            closeAllSheets();
            if (store.get().ui.navMode !== 'after') actions.setUi('navMode', 'after');
            router.switchTab('music');
            router.popToRoot();
          }),
          pbtn('Today’s Party', () => ensureParty()),
          pbtn('Group chat', async () => {
            closeAllSheets();
            await ensureParty();
            app.openGroupChat(PARTY);
          }),
          pbtn('Add music', () => {
            closeAllSheets();
            openAddMusic(app);
          }),
          pbtn('Profile', () => {
            closeAllSheets();
            router.switchTab('profile');
          }),
          pbtn('New playlist', () => {
            closeAllSheets();
            router.push('create-playlist');
          }),
        ),
      ),
      h(
        'section',
        { class: 'presenter__group' },
        h('h3', { class: 'presenter__label' }, 'Keyboard'),
        h('dl', { class: 'presenter__keys' }, shortcuts.map(([k, v]) => [h('dt', null, h('kbd', null, k)), h('dd', null, v)])),
      ),
      h(
        'div',
        { class: 'presenter__footer' },
        // State and uploaded files are cleared by main.js on the next load.
        pbtn('Reset demo', () => location.replace(`${location.pathname}?reset`)),
      ),
    ),
  );
}
