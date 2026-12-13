// One shared requestAnimationFrame loop. Runs only while something subscribes,
// so hidden screens and a paused player cost nothing.

const subscribers = new Set();
let frame = 0;

function loop(now) {
  if (!subscribers.size) {
    frame = 0;
    return;
  }
  frame = requestAnimationFrame(loop);
  for (const fn of [...subscribers]) {
    try {
      fn(now);
    } catch (err) {
      console.error('[ticker]', err);
    }
  }
}

export function onFrame(fn) {
  subscribers.add(fn);
  if (!frame) frame = requestAnimationFrame(loop);
  return () => subscribers.delete(fn);
}
