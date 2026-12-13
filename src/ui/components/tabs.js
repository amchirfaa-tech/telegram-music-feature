// Sub-tabs with a swipeable pager (Telegram's ViewPager tabs). The pager uses
// CSS scroll-snap, so swiping is native on touch; the indicator follows the
// scroll position continuously. Pages render lazily on first visit.

import { h, cx } from '../../core/dom.js';

export function createTabs({ tabs, initial = tabs[0].id, label = 'Sections', onChange }) {
  let active = initial;
  const rendered = new Set();
  const buttons = [];
  const pages = [];
  const indicator = h('span', { class: 'tabs__indicator', 'aria-hidden': 'true' });

  const strip = h(
    'div',
    { class: 'tabs', role: 'tablist', 'aria-label': label },
    tabs.map((tab, i) => {
      const btn = h(
        'button',
        {
          type: 'button',
          class: 'tab ripple',
          role: 'tab',
          id: `tab-${tab.id}`,
          'aria-controls': `page-${tab.id}`,
          'aria-selected': String(tab.id === active),
          tabindex: tab.id === active ? '0' : '-1',
          onclick: () => select(tab.id),
          onkeydown: (e) => {
            const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!dir) return;
            e.preventDefault();
            const next = tabs[(i + dir + tabs.length) % tabs.length];
            select(next.id);
            buttons[tabs.indexOf(next)].focus();
          },
        },
        tab.label,
      );
      buttons.push(btn);
      return btn;
    }),
    indicator,
  );

  const pager = h(
    'div',
    { class: 'pager' },
    tabs.map((tab) => {
      const page = h('section', { class: cx('page', `page--${tab.id}`), id: `page-${tab.id}`, role: 'tabpanel', 'aria-labelledby': `tab-${tab.id}` });
      pages.push(page);
      return page;
    }),
  );

  function ensure(id) {
    if (rendered.has(id)) return;
    const i = tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    rendered.add(id);
    tabs[i].render(pages[i]);
  }

  function setActive(id) {
    if (id === active && rendered.has(id)) return;
    active = id;
    buttons.forEach((b, i) => {
      const on = tabs[i].id === id;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    pages.forEach((p, i) => (p.inert = tabs[i].id !== id));
    ensure(id);
    onChange?.(id);
  }

  function select(id, { smooth = true } = {}) {
    const i = tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    ensure(id);
    pager.scrollTo({ left: i * pager.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    setActive(id);
  }

  function positionIndicator() {
    const width = pager.clientWidth || 1;
    const progress = pager.scrollLeft / width;
    const i = Math.max(0, Math.min(tabs.length - 1, Math.floor(progress)));
    const t = Math.min(1, Math.max(0, progress - i));
    const a = buttons[i];
    const b = buttons[Math.min(tabs.length - 1, i + 1)];
    if (!a) return;
    const inset = 12;
    const ax = a.offsetLeft + inset;
    const aw = a.offsetWidth - inset * 2;
    const bx = b.offsetLeft + inset;
    const bw = b.offsetWidth - inset * 2;
    indicator.style.transform = `translateX(${ax + (bx - ax) * t}px)`;
    indicator.style.width = `${aw + (bw - aw) * t}px`;
    if (Math.abs(progress - i) < 0.02 || Math.abs(progress - (i + 1)) < 0.02) ensure(tabs[Math.round(progress)].id);
    else ensure(tabs[Math.min(tabs.length - 1, i + 1)].id);
  }

  let settleTimer = 0;
  pager.addEventListener(
    'scroll',
    () => {
      positionIndicator();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const i = Math.round(pager.scrollLeft / (pager.clientWidth || 1));
        setActive(tabs[Math.max(0, Math.min(tabs.length - 1, i))].id);
      }, 90);
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    const i = tabs.findIndex((t) => t.id === active);
    pager.scrollLeft = i * pager.clientWidth;
    positionIndicator();
  }).observe(pager);

  ensure(active);
  pages.forEach((p, i) => (p.inert = tabs[i].id !== active));
  requestAnimationFrame(() => select(active, { smooth: false }));

  return {
    strip,
    pager,
    select,
    get active() {
      return active;
    },
    page: (id) => pages[tabs.findIndex((t) => t.id === id)],
    isRendered: (id) => rendered.has(id),
    rerender(id) {
      const i = tabs.findIndex((t) => t.id === id);
      if (i >= 0 && rendered.has(id)) tabs[i].render(pages[i]);
    },
  };
}
