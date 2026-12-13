// One song row, used by every list: library, playlists, albums, artists,
// search results and the import pickers (selection mode).

import { h, cx, longPress } from '../../core/dom.js';
import { icon } from '../icons.js';
import { avatar, cover, highlight, eqBars } from './common.js';
import { formatTime } from '../../core/format.js';
import { sel } from '../../domain/library.js';

/**
 * @param {object} app
 * @param {object} track
 * @param {object} o
 *   key, onPlay, menu (() => items), onMenu(anchorOrPoint), handle (bool), addedBy (user),
 *   subtitle, tokens (search highlight), mode: 'play' | 'select', selected, disabled,
 *   badge (string), onToggle
 */
export function trackRow(app, track, o = {}) {
  const s = app.store.get();
  const artist = o.artistName ?? s.artists[track.artistId]?.name ?? 'Unknown artist';
  const mode = o.mode || 'play';
  const title = track.title;
  const subtitleText = o.subtitle ?? `${artist}, ${formatTime(track.duration)}`;

  const art = h('span', { class: 'track-row__art' }, cover(o.art || sel.trackArt(s, track), 44, { radius: 10 }), mode === 'play' ? eqBars() : null);
  const text = h(
    'span',
    { class: 'track-row__text' },
    h('span', { class: 'track-row__title' }, o.tokens ? highlight(title, o.tokens) : title),
    h('span', { class: 'track-row__sub' }, o.tokens ? highlight(subtitleText, o.tokens) : subtitleText),
  );

  const main =
    mode === 'select'
      ? h(
          'button',
          {
            type: 'button',
            class: 'track-row__main ripple',
            role: 'checkbox',
            'aria-checked': String(Boolean(o.selected)),
            'aria-disabled': o.disabled ? 'true' : null,
            'aria-label': `${title} by ${artist}${o.badge ? `, ${o.badge}` : ''}`,
            onclick: () => {
              if (o.disabled) return;
              o.onToggle?.();
            },
          },
          h('span', { class: 'track-row__check', 'aria-hidden': 'true' }, icon('check', 16)),
          art,
          text,
          o.badge ? h('span', { class: 'track-row__badge' }, o.badge) : null,
        )
      : h(
          'button',
          {
            type: 'button',
            class: 'track-row__main ripple',
            'aria-label': `Play ${title} by ${artist}`,
            onclick: () => o.onPlay?.(),
          },
          art,
          text,
        );

  const end = [];
  if (o.addedBy) {
    const name = o.addedBy.id === s.meId ? 'you' : o.addedBy.name;
    end.push(h('span', { class: 'track-row__by', title: `Added by ${name}` }, avatar(o.addedBy, 22, { label: `Added by ${name}` })));
  }
  if (o.menu) {
    end.push(
      h(
        'button',
        {
          type: 'button',
          class: 'icon-btn icon-btn--sm track-row__more ripple',
          'aria-label': `More options for ${title}`,
          onclick: (e) => o.onMenu?.(e.currentTarget),
        },
        icon('more', 20),
      ),
    );
  }
  if (o.handle) {
    end.push(
      h(
        'button',
        {
          type: 'button',
          class: 'track-row__handle',
          'aria-label': `Reorder ${title}`,
          'aria-describedby': 'reorder-help',
        },
        icon('drag', 22),
      ),
    );
  }

  const row = h(
    'li',
    {
      class: cx('track-row', `track-row--${mode}`, o.selected && 'is-selected', o.disabled && 'is-disabled'),
      dataset: { trackId: track.id, key: o.key ?? track.id },
    },
    main,
    end,
  );

  if (o.menu && mode === 'play') {
    longPress(main, (e) => o.onMenu?.({ x: e.clientX, y: e.clientY }));
    main.addEventListener('keydown', (e) => {
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault();
        o.onMenu?.(main);
      }
    });
  }
  return row;
}

/** Toggle the current/playing markers on rows by key. */
export function markPlaying(list, currentKey, playing) {
  for (const row of list.querySelectorAll('.track-row')) {
    const isCurrent = currentKey != null && row.dataset.key === String(currentKey);
    row.classList.toggle('is-current', isCurrent);
    row.classList.toggle('is-playing', isCurrent && playing);
  }
}
