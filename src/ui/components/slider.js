// Seek slider: pointer scrubbing + full keyboard support (role="slider").

import { h } from '../../core/dom.js';
import { formatTime } from '../../core/format.js';

export function createSeekSlider({ label = 'Seek', onSeek, onScrub, className = '' }) {
  let duration = 0;
  let position = 0;
  let scrubbing = false;

  const fill = h('span', { class: 'slider__fill' });
  const thumb = h('span', { class: 'slider__thumb' });
  const slider = h(
    'div',
    {
      class: 'slider',
      role: 'slider',
      tabindex: '0',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': '0',
      'aria-valuenow': '0',
    },
    h('span', { class: 'slider__track' }, fill),
    thumb,
  );
  const elapsed = h('span', { class: 'seek__time' }, '0:00');
  const remaining = h('span', { class: 'seek__time' }, '0:00');
  const el = h('div', { class: `seek ${className}` }, slider, h('div', { class: 'seek__times' }, elapsed, remaining));

  function paint(pos) {
    const ratio = duration ? Math.max(0, Math.min(1, pos / duration)) : 0;
    fill.style.transform = `scaleX(${ratio})`;
    thumb.style.left = `${ratio * 100}%`;
    elapsed.textContent = formatTime(pos);
    remaining.textContent = `-${formatTime(Math.max(0, duration - pos))}`;
  }

  function aria(pos) {
    slider.setAttribute('aria-valuemax', String(Math.round(duration)));
    slider.setAttribute('aria-valuenow', String(Math.round(pos)));
    slider.setAttribute('aria-valuetext', `${formatTime(pos)} of ${formatTime(duration)}`);
  }

  function ratioFromEvent(e) {
    const rect = slider.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  }

  slider.addEventListener('pointerdown', (e) => {
    if (!duration) return;
    scrubbing = true;
    slider.classList.add('is-scrubbing');
    slider.setPointerCapture(e.pointerId);
    position = ratioFromEvent(e) * duration;
    paint(position);
    onScrub?.(position);
  });
  slider.addEventListener('pointermove', (e) => {
    if (!scrubbing) return;
    position = ratioFromEvent(e) * duration;
    paint(position);
    onScrub?.(position);
  });
  const finish = () => {
    if (!scrubbing) return;
    scrubbing = false;
    slider.classList.remove('is-scrubbing');
    aria(position);
    onSeek?.(position);
  };
  slider.addEventListener('pointerup', finish);
  slider.addEventListener('pointercancel', finish);
  slider.addEventListener('keydown', (e) => {
    if (!duration) return;
    const steps = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 };
    let next = null;
    if (e.key in steps) next = position + steps[e.key];
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = duration - 1;
    if (next == null) return;
    e.preventDefault();
    e.stopPropagation();
    position = Math.max(0, Math.min(duration, next));
    paint(position);
    aria(position);
    onSeek?.(position);
  });

  return {
    el,
    set(pos, dur) {
      if (scrubbing) return;
      const durationChanged = dur !== duration;
      duration = dur || 0;
      position = pos || 0;
      paint(position);
      if (durationChanged || Math.abs(Number(slider.getAttribute('aria-valuenow')) - position) >= 1) aria(position);
    },
    get scrubbing() {
      return scrubbing;
    },
  };
}
