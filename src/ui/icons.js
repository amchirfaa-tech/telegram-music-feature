// Original 24px line icons drawn for this prototype (Telegram-like weight).
// Static, trusted markup only.

import { fromMarkup } from '../core/dom.js';

const F = 'fill="currentColor" stroke="none"';

const PATHS = {
  search: '<circle cx="11" cy="11" r="6.6"/><path d="M20 20l-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M19.5 12H5M11 18l-6-6 6-6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  more: `<circle cx="12" cy="5.5" r="1.7" ${F}/><circle cx="12" cy="12" r="1.7" ${F}/><circle cx="12" cy="18.5" r="1.7" ${F}/>`,
  check: '<path d="M5 12.5l4.6 4.6L19.2 7.5"/>',
  play: `<path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.1-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6z" ${F}/>`,
  pause: `<rect x="6.3" y="5" width="4.2" height="14" rx="1.3" ${F}/><rect x="13.5" y="5" width="4.2" height="14" rx="1.3" ${F}/>`,
  next: `<path d="M5.5 6.4v11.2a1 1 0 0 0 1.55.83l8.4-5.6a1 1 0 0 0 0-1.66l-8.4-5.6A1 1 0 0 0 5.5 6.4z" ${F}/><rect x="16.4" y="5.2" width="2.6" height="13.6" rx="1.3" ${F}/>`,
  prev: `<path d="M18.5 6.4v11.2a1 1 0 0 1-1.55.83l-8.4-5.6a1 1 0 0 1 0-1.66l8.4-5.6a1 1 0 0 1 1.55.83z" ${F}/><rect x="5" y="5.2" width="2.6" height="13.6" rx="1.3" ${F}/>`,
  replay10: '<path d="M4.6 12.4A7.5 7.5 0 1 0 7 6.6"/><path d="M4.4 3.8v3.6h3.6"/><text x="12.2" y="15.4" font-size="7.4" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="Roboto, Arial, sans-serif">10</text>',
  forward10: '<path d="M19.4 12.4A7.5 7.5 0 1 1 17 6.6"/><path d="M19.6 3.8v3.6H16"/><text x="11.8" y="15.4" font-size="7.4" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="Roboto, Arial, sans-serif">10</text>',
  personAdd: '<circle cx="10" cy="8" r="3.6"/><path d="M3.6 19.2a6.4 6.4 0 0 1 12.8 0"/><path d="M19 7.5v6M16 10.5h6"/>',
  person: '<circle cx="12" cy="8.5" r="3.8"/><path d="M5.2 19.5a6.8 6.8 0 0 1 13.6 0"/>',
  group: '<circle cx="9" cy="8.6" r="3.1"/><path d="M3.4 18.6a5.6 5.6 0 0 1 11.2 0"/><circle cx="16.8" cy="9.6" r="2.5"/><path d="M15.6 14.1a4.6 4.6 0 0 1 5.4 4.5"/>',
  chat: '<path d="M20.2 11.3c0 4.2-3.8 7.5-8.4 7.5-1.2 0-2.3-.2-3.3-.6L4 19.7l1.3-3.7A7 7 0 0 1 3.6 11.3c0-4.2 3.7-7.5 8.3-7.5s8.3 3.3 8.3 7.5z"/>',
  'chat.fill': `<path d="M20.2 11.3c0 4.2-3.8 7.5-8.4 7.5-1.2 0-2.3-.2-3.3-.6L4 19.7l1.3-3.7A7 7 0 0 1 3.6 11.3c0-4.2 3.7-7.5 8.3-7.5s8.3 3.3 8.3 7.5z" ${F}/>`,
  chats: '<path d="M15.6 9.8c0 3.3-2.9 5.9-6.5 5.9-.9 0-1.8-.2-2.6-.5L3 16.3l1-2.8a5.5 5.5 0 0 1-1.4-3.7C2.6 6.5 5.5 3.9 9.1 3.9s6.5 2.6 6.5 5.9z"/><path d="M18 9.6a5.3 5.3 0 0 1 3.4 5 5.2 5.2 0 0 1-1.3 3.4l.9 2.6-3-1a6.7 6.7 0 0 1-2.4.4 6.5 6.5 0 0 1-5-2.2"/>',
  'chats.fill': `<path d="M15.6 9.8c0 3.3-2.9 5.9-6.5 5.9-.9 0-1.8-.2-2.6-.5L3 16.3l1-2.8a5.5 5.5 0 0 1-1.4-3.7C2.6 6.5 5.5 3.9 9.1 3.9s6.5 2.6 6.5 5.9z" ${F}/><path d="M18 9.6a5.3 5.3 0 0 1 3.4 5 5.2 5.2 0 0 1-1.3 3.4l.9 2.6-3-1a6.7 6.7 0 0 1-2.4.4 6.5 6.5 0 0 1-5-2.2"/>`,
  news: '<rect x="3.5" y="4.8" width="13" height="14.4" rx="2"/><path d="M16.5 9h2.6a1.4 1.4 0 0 1 1.4 1.4v6.4a2.4 2.4 0 0 1-4.8 0"/><path d="M7 8.8h6M7 12.2h6M7 15.6h4"/>',
  'news.fill': `<path d="M5.5 4.8h9a2 2 0 0 1 2 2v12.4h-11a2 2 0 0 1-2-2V6.8a2 2 0 0 1 2-2z" ${F}/><path d="M16.5 9h2.6a1.4 1.4 0 0 1 1.4 1.4v6.4a2.4 2.4 0 0 1-4.8 0"/><path d="M7 8.8h6M7 12.2h6M7 15.6h4" stroke="var(--nav-cut, #fff)"/>`,
  music: '<path d="M9 17.6V6.2l10-2.1v11.2"/><circle cx="6.6" cy="17.6" r="2.5"/><circle cx="16.6" cy="15.3" r="2.5"/>',
  'music.fill': `<path d="M9 17.6V6.2l10-2.1v11.2"/><circle cx="6.6" cy="17.6" r="2.6" ${F}/><circle cx="16.6" cy="15.3" r="2.6" ${F}/><path d="M9 6.2l10-2.1v3.2L9 9.4z" ${F}/>`,
  settings: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.9l1.6 2.3 2.7-.7.8 2.7 2.7.8-.7 2.7 2.3 1.6-2.3 1.6.7 2.7-2.7.8-.8 2.7-2.7-.7L12 21.1l-1.6-2.3-2.7.7-.8-2.7-2.7-.8.7-2.7L2.6 12l2.3-1.6-.7-2.7 2.7-.8.8-2.7 2.7.7z"/>',
  'settings.fill': `<path d="M12 2.9l1.6 2.3 2.7-.7.8 2.7 2.7.8-.7 2.7 2.3 1.6-2.3 1.6.7 2.7-2.7.8-.8 2.7-2.7-.7L12 21.1l-1.6-2.3-2.7.7-.8-2.7-2.7-.8.7-2.7L2.6 12l2.3-1.6-.7-2.7 2.7-.8.8-2.7 2.7.7z" ${F}/><circle cx="12" cy="12" r="3.1" fill="var(--nav-cut, #fff)" stroke="none"/>`,
  headphones: '<path d="M4 15.5V12a8 8 0 0 1 16 0v3.5"/><rect x="3.4" y="13.6" width="4.4" height="6.6" rx="1.6"/><rect x="16.2" y="13.6" width="4.4" height="6.6" rx="1.6"/>',
  heart: '<path d="M12 19.6s-7.4-4.5-7.4-9.9A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.4 2.5c0 5.4-7.4 9.9-7.4 9.9z"/>',
  drag: '<path d="M5 8.5h14M5 12h14M5 15.5h14"/>',
  shuffle: '<path d="M16 4.5h3.5V8M4.5 19.5l15-15M19.5 16v3.5H16M14.6 14.6l4.9 4.9M4.5 4.5l5 5"/>',
  channel: '<path d="M4 10.2v3.6A1.4 1.4 0 0 0 5.4 15.2h1.4l1.1 4.3h2l-.9-4.3 8.4 3.3V5.5l-8.4 3.3H5.4A1.4 1.4 0 0 0 4 10.2z"/><path d="M20.4 10.2v3.6"/>',
  bookmark: '<path d="M7 3.8h10a1 1 0 0 1 1 1v15.4l-6-4-6 4V4.8a1 1 0 0 1 1-1z"/>',
  'bookmark.fill': `<path d="M7 3.8h10a1 1 0 0 1 1 1v15.4l-6-4-6 4V4.8a1 1 0 0 1 1-1z" ${F}/>`,
  phone: '<rect x="6.8" y="2.8" width="10.4" height="18.4" rx="2.6"/><path d="M10.8 18.2h2.4"/>',
  folder: '<path d="M3.5 7.5A1.6 1.6 0 0 1 5.1 6h4.1l2 2.1h7.7a1.6 1.6 0 0 1 1.6 1.6v8A1.6 1.6 0 0 1 18.9 19H5.1a1.6 1.6 0 0 1-1.6-1.6z"/>',
  upload: '<path d="M12 15.5V4.5M7 9.5l5-5 5 5M5 19.5h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  edit: '<path d="M4 20h4L19.1 8.9a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4 16z"/><path d="M13.6 6.4l4 4"/>',
  trash: '<path d="M4.5 7h15M10 4h4M6.5 7l1 12.6a1 1 0 0 0 1 .9h7a1 1 0 0 0 1-.9l1-12.6M10 11v5.5M14 11v5.5"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4"/><path d="M5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6"/>',
  smile: '<circle cx="12" cy="12" r="8.6"/><path d="M8.6 14.2a4 4 0 0 0 6.8 0"/><circle cx="9.3" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="14.7" cy="10" r="1" fill="currentColor" stroke="none"/>',
  attach: '<path d="M19.2 11.4l-7.3 7.3a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6a3.1 3.1 0 0 1 4.4 4.4l-7.5 7.5a1.5 1.5 0 0 1-2.2-2.2l6.8-6.8"/>',
  mic: '<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.4V20.5"/>',
  send: `<path d="M3.6 11.2l16-7.3c.8-.4 1.6.4 1.2 1.2l-7.3 16c-.4.9-1.7.8-1.9-.2l-1.4-6.1-6.1-1.5c-1-.2-1.1-1.6-.2-2z" ${F}/>`,
  qr: '<rect x="4" y="4" width="6.2" height="6.2" rx="1.4"/><rect x="13.8" y="4" width="6.2" height="6.2" rx="1.4"/><rect x="4" y="13.8" width="6.2" height="6.2" rx="1.4"/><path d="M13.8 13.8h2.6v2.6h-2.6zM17.4 17.4H20V20h-2.6zM13.8 20h2.2M20 13.8v2.2"/>',
  camera: '<path d="M4 8.6A1.6 1.6 0 0 1 5.6 7h2.2l1.3-2h5.8l1.3 2h2.2A1.6 1.6 0 0 1 20 8.6v8.8a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 17.4z"/><circle cx="12" cy="12.8" r="3.4"/>',
  key: '<circle cx="8.2" cy="15.2" r="3.6"/><path d="M10.8 12.6L19 4.4M16 7.4l2.2 2.2M13.9 9.5l1.6 1.6"/>',
  bell: '<path d="M6 16.2V11a6 6 0 0 1 12 0v5.2l1.6 2H4.4z"/><path d="M10 20.2a2 2 0 0 0 4 0"/>',
  volume: '<path d="M4 9.5v5h3.5l4.5 3.8V5.7L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  pie: '<path d="M11.2 4.2a8 8 0 1 0 8.6 8.6h-8.6z"/><path d="M14.4 3.4a6.6 6.6 0 0 1 6.2 6.2h-6.2z"/>',
  laptop: '<rect x="5" y="5.4" width="14" height="10.2" rx="1.6"/><path d="M3 18.8h18"/>',
  battery: `<rect x="3.4" y="7.6" width="15.2" height="8.8" rx="2.2"/><path d="M21 10.6v2.8"/><rect x="5.8" y="10" width="6" height="4" rx=".8" ${F}/>`,
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.6 3.5 5.5 3.5 8.6s-1.1 6-3.5 8.6c-2.4-2.6-3.5-5.5-3.5-8.6s1.1-6 3.5-8.6z"/>',
  star: '<path d="M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2M12 19.2v2.2M4.6 4.6l1.5 1.5M17.9 17.9l1.5 1.5M2.6 12h2.2M19.2 12h2.2M4.6 19.4l1.5-1.5M17.9 6.1l1.5-1.5"/>',
  moon: '<path d="M19.6 14.6A8 8 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2z"/>',
  queueNext: `<path d="M4 6.5h12M4 11h12M4 15.5h7"/><path d="M15 14v6l4.6-3z" ${F}/>`,
  album: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="2.6"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.6M12 7.8v.4"/>',
  lock: '<rect x="5.2" y="10.4" width="13.6" height="10" rx="2.2"/><path d="M8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  logout: '<path d="M14.5 4.5H18a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-3.5"/><path d="M10 16.5L5.5 12 10 7.5M5.5 12h9.5"/>',
  sparkles: '<path d="M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7zM18.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  open: '<path d="M14 4.5h5.5V10M19.5 4.5l-8 8M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  live: '<circle cx="12" cy="12" r="2.6"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
};

export function iconMarkup(name, size = 24, { filled = false, label = null, className = '' } = {}) {
  const body = (filled && PATHS[`${name}.fill`]) || PATHS[name] || PATHS.music;
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${body}</svg>`;
}

export function icon(name, size = 24, opts = {}) {
  return fromMarkup(iconMarkup(name, size, opts));
}
