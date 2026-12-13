// Runs the unit tests in Node 18+:  node tests/node-runner.mjs  (or npm test)
// The same suite runs in the browser at tests/index.html.

import { run } from './harness.js';
import './unit.test.js';

const { passed, failed, results } = await run();
for (const r of results) {
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}`);
  if (!r.ok) console.log(`     ${r.error}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
