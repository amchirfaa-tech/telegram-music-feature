// Fractional indexing for playlist order.
//
// Every playlist item carries a `rank` string. Moving or inserting an item only
// assigns it a new rank between its neighbours, so concurrent edits from
// different members never rewrite each other's positions (the server simply
// stores ranks; ties are broken by item id). Same algorithm as Figma/Linear.

export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function midpoint(a, b) {
  if (b !== null && a >= b) throw new Error(`rank order violated: "${a}" >= "${b}"`);
  if (a.endsWith('0') || (b && b.endsWith('0'))) throw new Error('rank must not end with "0"');
  if (b !== null) {
    let n = 0;
    while ((a[n] || '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)];
  if (b && b.length > 1) return b.slice(0, 1);
  return DIGITS[da] + midpoint(a.slice(1), null);
}

/** A rank strictly between `before` and `after` (either may be null = open end). */
export function rankBetween(before, after) {
  return midpoint(before ?? '', after ?? null);
}

/** `n` increasing ranks after `prev` (null = start of an empty list). */
export function ranksAfter(prev, n) {
  const out = [];
  let cur = prev ?? null;
  for (let i = 0; i < n; i++) {
    cur = rankBetween(cur, null);
    out.push(cur);
  }
  return out;
}

export function compareRank(x, y) {
  if (x.rank !== y.rank) return x.rank < y.rank ? -1 : 1;
  if (x.id === y.id) return 0;
  return x.id < y.id ? -1 : 1;
}

/** New rank for the item at `fromIndex` when it is dropped at `toIndex` of `sorted`. */
export function rankForMove(sorted, fromIndex, toIndex) {
  const rest = sorted.filter((_, i) => i !== fromIndex);
  const before = rest[toIndex - 1]?.rank ?? null;
  const after = rest[toIndex]?.rank ?? null;
  return rankBetween(before, after);
}
