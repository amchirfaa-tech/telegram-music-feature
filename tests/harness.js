// A tiny test harness shared by the browser page (tests/index.html) and Node
// (tests/node-runner.mjs). No dependencies, so the suite runs anywhere.

const registered = [];

export function test(name, fn) {
  registered.push({ name, fn });
}

export class AssertionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AssertionError';
  }
}

export function assert(condition, message = 'assertion failed') {
  if (!condition) throw new AssertionError(message);
}

/** Deep equality through JSON (enough for the plain data this suite compares). */
export function eq(actual, expected, message = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new AssertionError(`${message ? `${message}: ` : ''}expected ${e}, got ${a}`);
}

export function near(actual, expected, tolerance = 1e-6, message = '') {
  if (!(Math.abs(actual - expected) <= tolerance)) {
    throw new AssertionError(`${message ? `${message}: ` : ''}expected ${expected} ± ${tolerance}, got ${actual}`);
  }
}

export async function run() {
  const results = [];
  for (const { name, fn } of registered) {
    const started = performance.now();
    try {
      await fn();
      results.push({ name, ok: true, ms: performance.now() - started });
    } catch (err) {
      results.push({ name, ok: false, ms: performance.now() - started, error: err?.message || String(err) });
    }
  }
  const failed = results.filter((r) => !r.ok).length;
  return { passed: results.length - failed, failed, results };
}
