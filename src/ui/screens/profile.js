// Profile tab, which now also holds Settings (the redundant Settings tab is
// replaced by Music). The "before" Settings tab is kept for Before/After demos.
// Music settings live here too: Profile › Settings › Music.

import { h } from '../../core/dom.js';
import { avatar, cell, tintIcon, toggle, appBar, sectionHead } from '../components/common.js';
import { openSheet } from '../components/sheet.js';
import { toast } from '../components/toast.js';
import { formatSize, plural } from '../../core/format.js';
import { scope, fill } from './shared.js';

const SETTINGS = [
  { id: 'notifications', label: 'Notifications and Sounds', icon: 'bell', color: '#F2554D' },
  { id: 'privacy', label: 'Privacy and Security', icon: 'lock', color: '#3DB26B' },
  { id: 'data', label: 'Data and Storage', icon: 'pie', color: '#34A8E0' },
  { id: 'chat', label: 'Chat Settings', icon: 'chat', color: '#3A7FE8' },
  { id: 'music', label: 'Music', icon: 'music', color: '#C254D6', isNew: true },
  { id: 'power', label: 'Power Saving', icon: 'battery', color: '#F08A35' },
  { id: 'devices', label: 'Devices', icon: 'laptop', color: '#5A8DEB', value: '2' },
  { id: 'language', label: 'Language', icon: 'globe', color: '#8C6CF2', value: 'English' },
];

const HELP = [
  { id: 'premium', label: 'Telegram Premium', icon: 'star', color: '#9B6BF2' },
  { id: 'faq', label: 'Telegram FAQ', icon: 'info', color: '#33A9E0' },
];

function settingsList(app, { withMusic }) {
  const notInPrototype = () => toast({ iconName: 'info', text: 'This setting is not part of the Music prototype.' });
  const row = (item) =>
    h(
      'li',
      null,
      cell({
        leading: tintIcon(item.icon, item.color, 34),
        title: item.isNew ? [item.label, h('span', { class: 'badge-new' }, 'New')] : item.label,
        end: item.value ? h('span', { class: 'cell__value' }, item.value) : null,
        onClick: item.id === 'music' ? () => app.router.push('settings-music') : notInPrototype,
      }),
    );
  return [
    h('ul', { class: 'list-card', 'aria-label': 'Settings' }, SETTINGS.filter((x) => withMusic || x.id !== 'music').map(row)),
    h('ul', { class: 'list-card', 'aria-label': 'Help' }, HELP.map(row)),
  ];
}

export function profileScreen(app) {
  const { store } = app;
  const life = scope();
  const scroller = h('div', { class: 'screen__scroll' });
  const el = h('section', { class: 'profile' }, scroller);

  function render() {
    const s = store.get();
    const me = s.users[s.meId];
    const after = s.ui.navMode === 'after';
    fill(
      scroller,
      h(
        'div',
        { class: 'profile__hero' },
        avatar(me, 104, { className: 'profile__avatar' }),
        h('h1', { class: 'profile__name' }, me.name),
        h('p', { class: 'profile__status' }, 'online'),
      ),
      h(
        'ul',
        { class: 'list-card info-card', 'aria-label': 'Info' },
        h('li', null, cell({ title: me.phone, subtitle: 'Mobile' })),
        h('li', null, cell({ title: `@${me.username}`, subtitle: 'Username' })),
      ),
      sectionHead('Settings', null, { id: 'profile-settings' }),
      after ? h('p', { class: 'section-note' }, 'Settings now live here in your profile. The bottom bar has room for Music.') : null,
      settingsList(app, { withMusic: after }),
      h('p', { class: 'app-version' }, 'Telegram Music concept prototype'),
    );
  }

  render();
  life.add(store.watch((s) => s.ui.navMode, render));
  return { el, chrome: { nav: true, mini: true }, onReselect: () => scroller.scrollTo({ top: 0, behavior: 'smooth' }), destroy: life.dispose };
}

/** Today's Settings tab, shown in the "Before" navigation for comparison. */
export function settingsScreen(app) {
  const { store } = app;
  const s = store.get();
  const me = s.users[s.meId];
  const scroller = h(
    'div',
    { class: 'screen__scroll' },
    h(
      'div',
      { class: 'page__inner' },
      h('ul', { class: 'list-card' }, h('li', null, cell({ leading: avatar(me, 56), title: me.name, subtitle: `${me.phone}, @${me.username}`, onClick: () => app.router.switchTab('profile') }))),
      settingsList(app, { withMusic: false }),
    ),
  );
  return {
    el: h('section', { class: 'settings' }, h('header', { class: 'tab-header' }, h('h1', { class: 'tab-header__title' }, 'Settings')), scroller),
    chrome: { nav: true, mini: true },
  };
}

// ---------------------------------------------------------------- Music settings

const INVITES = [
  { id: 'everybody', label: 'Everybody' },
  { id: 'contacts', label: 'My contacts' },
  { id: 'nobody', label: 'Nobody' },
];

export function musicSettingsScreen(app) {
  const { store, actions } = app;
  const life = scope();
  const scroller = h('div', { class: 'screen__scroll' });

  function render() {
    const s = store.get();
    const st = s.settings;
    const uploads = Object.values(s.tracks).filter((t) => t.file && s.libraryIds.includes(t.id));
    const bytes = uploads.reduce((sum, t) => sum + (t.file.size || 0), 0);
    fill(
      scroller,
      sectionHead('Privacy'),
      h(
        'ul',
        { class: 'list-card' },
        h(
          'li',
          null,
          cell({
            title: 'Who can add me to playlists',
            subtitle: INVITES.find((x) => x.id === st.invites)?.label,
            onClick: pickInvites,
          }),
        ),
        h(
          'li',
          null,
          cell({
            title: 'Show what I’m listening to',
            subtitle: 'Members of your shared playlists see when you’re listening.',
            end: toggle({ checked: st.shareListening, label: 'Show what I’m listening to', onChange: (v) => actions.setSetting('shareListening', v) }),
          }),
        ),
      ),
      sectionHead('Playback'),
      h(
        'ul',
        { class: 'list-card' },
        h(
          'li',
          null,
          cell({
            title: 'Download songs others add',
            subtitle: 'New songs in shared playlists are saved for offline listening on Wi-Fi.',
            end: toggle({ checked: st.autoDownload, label: 'Download songs others add', onChange: (v) => actions.setSetting('autoDownload', v) }),
          }),
        ),
      ),
      sectionHead('Storage'),
      h(
        'ul',
        { class: 'list-card' },
        h('li', null, cell({ title: 'Uploaded from this phone', subtitle: uploads.length ? `${plural(uploads.length, 'song')}, ${formatSize(bytes)}` : 'No uploads yet' })),
      ),
      h('p', { class: 'section-note' }, 'Songs you add from chats stay linked to the original message, so they play from the Telegram cloud on all your devices.'),
    );
  }

  function pickInvites() {
    const current = store.get().settings.invites;
    openSheet({
      title: 'Who can add me to playlists',
      subtitle: 'People you block can never add you.',
      body: (sheet) =>
        h(
          'div',
          { class: 'sheet-list', role: 'radiogroup', 'aria-label': 'Who can add me to playlists' },
          INVITES.map((opt) =>
            h(
              'button',
              {
                type: 'button',
                class: 'cell ripple radio-cell',
                role: 'radio',
                'aria-checked': String(opt.id === current),
                onclick: () => {
                  actions.setSetting('invites', opt.id);
                  sheet.close('pick');
                },
              },
              h('span', { class: 'radio-cell__dot', 'aria-hidden': 'true' }),
              h('span', { class: 'cell__body' }, h('span', { class: 'cell__title' }, opt.label)),
            ),
          ),
        ),
    });
  }

  render();
  life.add(store.watch((s) => s.settings, render), store.watch((s) => s.libraryIds, render));
  return {
    el: h('section', { class: 'settings-music' }, appBar({ title: 'Music', onBack: () => app.router.pop() }), scroller),
    chrome: { nav: false, mini: true },
    destroy: life.dispose,
  };
}

