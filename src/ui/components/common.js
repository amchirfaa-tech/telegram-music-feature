import { h, cx } from '../../core/dom.js';
import { icon } from '../icons.js';
import { AVATAR_COLORS } from '../../domain/constants.js';
import { initials } from '../../core/format.js';
import { artUrl, artSrc } from '../art.js';
import { matchRanges } from '../../domain/search.js';

const stripSymbols = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\s'’]/gu, ' ');

/** Telegram-style avatar: gradient circle with initials, or a cover image. */
export function avatar(entity, size = 40, { className, art = null, label = null } = {}) {
  const style = { '--size': `${size}px` };
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };
  if (entity?.kind === 'saved') {
    return h('span', { class: cx('avatar avatar--saved', className), style, ...a11y }, icon('bookmark', Math.round(size * 0.48), { filled: true }));
  }
  if (art) {
    const img = h('img', { class: 'avatar__img', alt: '', draggable: 'false' });
    setArt(img, art);
    return h('span', { class: cx('avatar avatar--art', className), style, ...a11y }, img);
  }
  const [a1, a2] = AVATAR_COLORS[(entity?.color ?? 5) % AVATAR_COLORS.length];
  const name = entity?.name || entity?.title || '?';
  return h('span', { class: cx('avatar', className), style: { ...style, '--a1': a1, '--a2': a2 }, ...a11y }, initials(stripSymbols(name)));
}

export function setArt(img, spec) {
  const url = artUrl(spec);
  if (url) {
    img.src = url;
    return;
  }
  artSrc(spec).then((src) => {
    if (src) img.src = src;
  });
}

export function cover(spec, size = 48, { radius, className, alt = '' } = {}) {
  const img = h('img', {
    class: cx('cover', className),
    alt,
    draggable: 'false',
    decoding: 'async',
    style: { '--size': `${size}px`, '--radius': `${radius ?? Math.round(size * 0.22)}px` },
  });
  setArt(img, spec);
  return img;
}

export function iconButton(name, label, onClick, { className, size = 24, variant, filled = false, pressed = null, id } = {}) {
  return h(
    'button',
    {
      type: 'button',
      class: cx('icon-btn ripple', variant && `icon-btn--${variant}`, className),
      'aria-label': label,
      title: label,
      'aria-pressed': pressed == null ? null : String(pressed),
      id,
      onclick: onClick,
    },
    icon(name, size, { filled }),
  );
}

export function button(label, { icon: iconName, variant = 'primary', onClick, className, disabled = false, size, type = 'button', ariaLabel } = {}) {
  return h(
    'button',
    {
      type,
      class: cx('btn ripple', `btn--${variant}`, size && `btn--${size}`, className),
      disabled,
      'aria-label': ariaLabel,
      onclick: onClick,
    },
    iconName ? icon(iconName, size === 'sm' ? 18 : 20) : null,
    h('span', { class: 'btn__label' }, label),
  );
}

/** Settings-style list cell. Renders a <button> when clickable. */
export function cell({ leading, title, subtitle, end, onClick, className, danger = false, role, ariaChecked, disabled = false, titleId } = {}) {
  const tag = onClick ? 'button' : 'div';
  return h(
    tag,
    {
      type: onClick ? 'button' : null,
      class: cx('cell', onClick && 'ripple', danger && 'cell--danger', className),
      onclick: onClick,
      role,
      'aria-checked': ariaChecked == null ? null : String(ariaChecked),
      disabled: disabled || null,
    },
    leading ? h('span', { class: 'cell__leading' }, leading) : null,
    h('span', { class: 'cell__body' }, h('span', { class: 'cell__title', id: titleId }, title), subtitle ? h('span', { class: 'cell__subtitle' }, subtitle) : null),
    end ? h('span', { class: 'cell__end' }, end) : null,
  );
}

/** Coloured circular icon used in Settings rows. */
export function tintIcon(name, color, size = 32) {
  return h('span', { class: 'tint-icon', style: { '--tint': color, '--size': `${size}px` }, 'aria-hidden': 'true' }, icon(name, Math.round(size * 0.6)));
}

export function toggle({ checked = false, label, onChange, disabled = false }) {
  const el = h(
    'button',
    {
      type: 'button',
      class: 'switch',
      role: 'switch',
      'aria-checked': String(checked),
      'aria-label': label,
      disabled: disabled || null,
      onclick: () => {
        const next = el.getAttribute('aria-checked') !== 'true';
        el.setAttribute('aria-checked', String(next));
        onChange?.(next);
      },
    },
    h('span', { class: 'switch__thumb' }),
  );
  return el;
}

/** Text with matched ranges wrapped in <mark>. Safe: builds text nodes only. */
export function highlight(text, tokens) {
  if (!tokens?.length) return document.createTextNode(text);
  const ranges = matchRanges(text, tokens);
  if (!ranges.length) return document.createTextNode(text);
  const frag = document.createDocumentFragment();
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) frag.append(text.slice(at, start));
    frag.append(h('mark', { class: 'hl' }, text.slice(start, end)));
    at = end;
  }
  if (at < text.length) frag.append(text.slice(at));
  return frag;
}

export function emptyState({ iconName = 'music', title, text, action }) {
  return h(
    'div',
    { class: 'empty' },
    h('span', { class: 'empty__icon', 'aria-hidden': 'true' }, icon(iconName, 32)),
    h('p', { class: 'empty__title' }, title),
    text ? h('p', { class: 'empty__text' }, text) : null,
    action || null,
  );
}

export function sectionHead(title, action = null, { id } = {}) {
  return h('div', { class: 'section-head' }, h('h2', { class: 'section-head__title', id }, title), action);
}

/** Small app bar used by pushed screens. */
export function appBar({ title, subtitle, onBack, actions = [], leading = null, className, titleId } = {}) {
  return h(
    'header',
    { class: cx('appbar', className) },
    onBack ? iconButton('back', 'Back', onBack, { className: 'appbar__back' }) : null,
    leading,
    h('div', { class: 'appbar__titles' }, h('h1', { class: 'appbar__title', id: titleId }, title), subtitle ? h('p', { class: 'appbar__subtitle' }, subtitle) : null),
    h('div', { class: 'appbar__actions' }, actions),
  );
}

export function eqBars() {
  return h('span', { class: 'eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
}
