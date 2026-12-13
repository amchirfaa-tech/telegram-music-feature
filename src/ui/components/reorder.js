// Drag-to-reorder for track lists (Telegram's ItemTouchHelper equivalent).
// Pointer: grab the ≡ handle, drag, drop — neighbours slide out of the way and
// the list auto-scrolls near its edges. Keyboard: focus the handle and use
// Arrow Up / Arrow Down; each move is announced to screen readers.

import { getScale, announce, prefersReducedMotion } from '../../core/dom.js';

export function enableReorder(list, { scroller, onMove, describe }) {
  let drag = null;
  let raf = 0;

  function rowsOf() {
    return [...list.children].filter((r) => r.matches('.track-row'));
  }

  function onPointerDown(e) {
    const handle = e.target.closest('.track-row__handle');
    if (!handle || e.button > 0) return;
    const row = handle.closest('.track-row');
    const rows = rowsOf();
    const from = rows.indexOf(row);
    if (from < 0) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const scale = getScale(list);
    const listTop = list.getBoundingClientRect().top;
    const tops = rows.map((r) => (r.getBoundingClientRect().top - listTop) / scale);
    const heights = rows.map((r) => r.offsetHeight);
    drag = { row, rows, from, to: from, startY: e.clientY, lastY: e.clientY, startScroll: scroller.scrollTop, scale, tops, heights, handle, pointerId: e.pointerId };
    row.classList.add('is-dragging');
    list.classList.add('is-reordering');
    navigator.vibrate?.(8);
    loop();
  }

  function update() {
    if (!drag) return;
    const { row, rows, from, tops, heights, startY, lastY, startScroll, scale } = drag;
    const dy = (lastY - startY) / scale + (scroller.scrollTop - startScroll);
    row.style.transform = `translateY(${dy}px) scale(1.02)`;
    const center = tops[from] + heights[from] / 2 + dy;
    let to = from;
    for (let i = 0; i < rows.length; i++) {
      const mid = tops[i] + heights[i] / 2;
      if (i < from && center < mid) {
        to = Math.min(to, i);
      } else if (i > from && center > mid) {
        to = i;
      }
    }
    drag.to = to;
    const shift = heights[from];
    rows.forEach((r, i) => {
      if (r === row) return;
      let offset = 0;
      if (from < to && i > from && i <= to) offset = -shift;
      if (to < from && i >= to && i < from) offset = shift;
      r.style.transform = offset ? `translateY(${offset}px)` : '';
    });
  }

  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function tick() {
      if (!drag) return;
      const bounds = scroller.getBoundingClientRect();
      const edge = 56 * drag.scale;
      let speed = 0;
      if (drag.lastY < bounds.top + edge) speed = -Math.ceil((bounds.top + edge - drag.lastY) / 6);
      else if (drag.lastY > bounds.bottom - edge) speed = Math.ceil((drag.lastY - (bounds.bottom - edge)) / 6);
      if (speed) scroller.scrollTop += speed;
      update();
      raf = requestAnimationFrame(tick);
    });
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.lastY = e.clientY;
  }

  function finish(commit) {
    if (!drag) return;
    cancelAnimationFrame(raf);
    const { row, rows, from, to } = drag;
    const before = row.getBoundingClientRect().top;
    list.classList.add('no-anim');
    rows.forEach((r) => (r.style.transform = ''));
    row.classList.remove('is-dragging');
    list.classList.remove('is-reordering');
    const key = row.dataset.key;
    drag = null;
    if (commit && to !== from) {
      // Move the node now so the store re-render is a no-op, then animate it home.
      const ref = to > from ? rowsOf()[to].nextSibling : rowsOf()[to];
      list.insertBefore(row, ref);
      onMove(from, to, key);
      announce(`${describe?.(key) ?? 'Item'} moved to position ${to + 1} of ${rows.length}`);
    }
    const after = row.getBoundingClientRect().top;
    void list.offsetHeight;
    list.classList.remove('no-anim');
    const dy = (before - after) / getScale(list);
    if (Math.abs(dy) > 1 && !prefersReducedMotion()) {
      row.animate([{ transform: `translateY(${dy}px) scale(1.02)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' });
    }
  }

  function onKeyDown(e) {
    const handle = e.target.closest('.track-row__handle');
    if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = handle.closest('.track-row');
    const rows = rowsOf();
    const from = rows.indexOf(row);
    const to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (from < 0 || to < 0 || to >= rows.length) return;
    const key = row.dataset.key;
    onMove(from, to, key);
    requestAnimationFrame(() => {
      list.querySelector(`.track-row[data-key="${CSS.escape(key)}"] .track-row__handle`)?.focus({ preventScroll: false });
    });
    announce(`${describe?.(key) ?? 'Item'} moved to position ${to + 1} of ${rows.length}`);
  }

  const up = (e) => drag && e.pointerId === drag.pointerId && finish(true);
  const cancel = (e) => drag && e.pointerId === drag.pointerId && finish(false);
  list.addEventListener('pointerdown', onPointerDown);
  list.addEventListener('pointermove', onPointerMove);
  list.addEventListener('pointerup', up);
  list.addEventListener('pointercancel', cancel);
  list.addEventListener('keydown', onKeyDown);

  return () => {
    finish(false);
    list.removeEventListener('pointerdown', onPointerDown);
    list.removeEventListener('pointermove', onPointerMove);
    list.removeEventListener('pointerup', up);
    list.removeEventListener('pointercancel', cancel);
    list.removeEventListener('keydown', onKeyDown);
  };
}
