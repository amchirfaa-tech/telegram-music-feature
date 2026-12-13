// Floating bottom navigation. "after" = the proposal (Music replaces the
// redundant Settings tab); "before" = today's layout, for Before / After demos.

import { h, cx } from '../../core/dom.js';
import { icon } from '../icons.js';
import { avatar } from './common.js';

export const NAV_TABS = {
  after: [
    { id: 'news', label: 'News', icon: 'news' },
    { id: 'chats', label: 'Chats', icon: 'chats' },
    { id: 'music', label: 'Music', icon: 'music' },
    { id: 'profile', label: 'Profile', icon: null },
  ],
  before: [
    { id: 'news', label: 'News', icon: 'news' },
    { id: 'chats', label: 'Chats', icon: 'chats' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
    { id: 'profile', label: 'Profile', icon: null },
  ],
};

export function createBottomNav(app) {
  const el = h('nav', { class: 'bottom-nav', 'aria-label': 'Main' });
  let mode = null;

  function render() {
    const s = app.store.get();
    mode = s.ui.navMode;
    const unread = Object.values(s.chats).reduce((sum, c) => sum + (c.unread || 0), 0);
    const me = s.users[s.meId];
    el.replaceChildren(
      ...NAV_TABS[mode].map((tab) => {
        const active = app.router.tab === tab.id;
        return h(
          'button',
          {
            type: 'button',
            class: cx('bottom-nav__item', active && 'is-active'),
            'aria-current': active ? 'page' : null,
            dataset: { tab: tab.id },
            onclick: () => app.router.switchTab(tab.id),
          },
          h('span', { class: 'bottom-nav__pill', 'aria-hidden': 'true' }),
          h(
            'span',
            { class: 'bottom-nav__icon' },
            tab.icon ? icon(tab.icon, 26, { filled: active }) : avatar(me, 26, { className: 'bottom-nav__avatar' }),
            tab.id === 'chats' && unread ? h('span', { class: 'bottom-nav__badge', 'aria-label': `${unread} unread` }, String(unread)) : null,
          ),
          h('span', { class: 'bottom-nav__label' }, tab.label),
        );
      }),
    );
  }

  render();
  app.router.on('change', render);
  app.store.watch((s) => s.ui.navMode, render);
  app.store.watch((s) => s.chats, render);

  return {
    el,
    render,
    itemFor: (id) => el.querySelector(`[data-tab="${id}"]`),
  };
}
