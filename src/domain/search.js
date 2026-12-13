// Library search across songs, playlists, artists and albums.
// Token-based, accent-insensitive; word-prefix matches rank above substrings.

import { normalize } from '../core/format.js';
import { sel } from './library.js';

const WORD_BREAK = /[\s\-–—(&.,'"!?/]/;

export function tokenize(query) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/** 0 = no match. Every token must appear somewhere in `text`. */
export function matchScore(text, tokens) {
  const hay = normalize(text);
  if (!hay || !tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    const idx = hay.indexOf(token);
    if (idx < 0) return 0;
    const atWord = idx === 0 || WORD_BREAK.test(hay[idx - 1]);
    score += atWord ? 2 : 1;
  }
  const phrase = tokens.join(' ');
  if (hay === phrase) score += 4;
  else if (hay.startsWith(phrase)) score += 2;
  return score;
}

/** Ranges [start, end) of `text` that match any token — for highlighting. */
export function matchRanges(text, tokens) {
  const hay = normalize(text);
  const ranges = [];
  for (const token of tokens) {
    let from = 0;
    while (token && (from = hay.indexOf(token, from)) >= 0) {
      ranges.push([from, from + token.length]);
      from += token.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}

const byScore = (a, b) => b.score - a.score;

export function searchMusic(state, query, { limit = 30 } = {}) {
  const tokens = tokenize(query);
  const empty = { tokens, playlists: [], artists: [], albums: [], tracks: [], total: 0 };
  if (!tokens.length) return empty;

  const playlists = sel
    .playlists(state)
    .map((p) => ({ item: p, score: matchScore(p.title, tokens) }))
    .filter((r) => r.score)
    .sort(byScore);

  const artists = sel
    .artistsInLibrary(state)
    .map((a) => ({ item: a, score: matchScore(a.artist.name, tokens) }))
    .filter((r) => r.score)
    .sort(byScore);

  const albums = sel
    .albumsInLibrary(state)
    .map((al) => {
      const artist = state.artists[al.artistId]?.name || '';
      const score = Math.max(matchScore(al.title, tokens) * 1.5, matchScore(`${al.title} ${artist}`, tokens));
      return { item: al, score };
    })
    .filter((r) => r.score)
    .sort(byScore);

  const tracks = sel
    .libraryTracks(state)
    .map((t) => {
      const artist = state.artists[t.artistId]?.name || '';
      const album = state.albums[t.albumId]?.title || '';
      const score = Math.max(matchScore(t.title, tokens) * 1.5, matchScore(`${t.title} ${artist} ${album}`, tokens));
      return { item: t, score };
    })
    .filter((r) => r.score)
    .sort(byScore);

  const result = {
    tokens,
    playlists: playlists.slice(0, limit).map((r) => r.item),
    artists: artists.slice(0, limit).map((r) => r.item),
    albums: albums.slice(0, limit).map((r) => r.item),
    tracks: tracks.slice(0, limit).map((r) => r.item),
  };
  result.total = result.playlists.length + result.artists.length + result.albums.length + result.tracks.length;
  return result;
}
