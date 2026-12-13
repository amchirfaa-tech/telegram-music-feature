// Unit tests for the parts a Telegram client would port as-is: playlist
// ordering, Listening Together sync math, search, ID3 import, the song
// generator, the library actions and the formatting helpers.

import { test, assert, eq, near } from './harness.js';
import { rankBetween, ranksAfter, compareRank, rankForMove } from '../src/domain/ordering.js';
import { sessionPositionAt, driftCorrection, estimateClockOffset } from '../src/domain/collab.js';
import { tokenize, matchScore, matchRanges, searchMusic } from '../src/domain/search.js';
import { parseID3, parseFileName } from '../src/audio/id3.js';
import { GENRES, songPlan, songDuration, eventsForStep } from '../src/audio/synth.js';
import { createSeedState } from '../src/domain/seed.js';
import { createActions, playlistItems, sel } from '../src/domain/library.js';
import { createStore } from '../src/core/store.js';
import { mulberry32 } from '../src/core/random.js';
import { formatTime, formatTotal, plural, formatCount, joinNames, initials, normalize, dayLabel, firstName } from '../src/core/format.js';

const NOW = new Date(2026, 11, 13, 10, 0, 0).getTime();
const fresh = () => {
  const store = createStore(createSeedState(NOW));
  return { store, actions: createActions(store) };
};
const order = (state, pid) => playlistItems(state, pid).map((i) => i.trackId);

// ------------------------------------------------------------ ordering

test('ordering: rankBetween returns a rank strictly between its neighbours', () => {
  const a = rankBetween(null, null);
  const b = rankBetween(a, null);
  const mid = rankBetween(a, b);
  assert(a < mid && mid < b, `${a} < ${mid} < ${b}`);
  const first = rankBetween(null, a);
  assert(first < a, `${first} < ${a}`);
});

test('ordering: 2,000 random inserts keep a strict total order', () => {
  const rnd = mulberry32(42);
  const ranks = [rankBetween(null, null)];
  for (let i = 0; i < 2000; i++) {
    const at = Math.floor(rnd() * (ranks.length + 1));
    ranks.splice(at, 0, rankBetween(ranks[at - 1] ?? null, ranks[at] ?? null));
  }
  for (let i = 1; i < ranks.length; i++) assert(ranks[i - 1] < ranks[i], `rank ${i - 1} "${ranks[i - 1]}" < rank ${i} "${ranks[i]}"`);
  assert(ranks.every((r) => !r.endsWith('0')), 'no rank ends with "0"');
});

test('ordering: ranksAfter appends increasing ranks', () => {
  const ranks = ranksAfter(null, 50);
  for (let i = 1; i < ranks.length; i++) assert(ranks[i - 1] < ranks[i]);
  const more = ranksAfter(ranks[ranks.length - 1], 3);
  assert(more[0] > ranks[ranks.length - 1]);
});

test('ordering: equal ranks fall back to the item id', () => {
  eq([{ id: 'b', rank: 'V' }, { id: 'a', rank: 'V' }].sort(compareRank).map((i) => i.id), ['a', 'b']);
});

test('ordering: concurrent moves by two members both survive the merge', () => {
  const ranks = ranksAfter(null, 5);
  const items = ['A', 'B', 'C', 'D', 'E'].map((id, i) => ({ id, rank: ranks[i] }));
  // Both members start from the same snapshot.
  const aRank = rankForMove(items, 0, 2); // member 1: A goes right after C
  const eRank = rankForMove(items, 4, 1); // member 2: E goes right before B
  const merged = items.map((i) => (i.id === 'A' ? { ...i, rank: aRank } : i.id === 'E' ? { ...i, rank: eRank } : i));
  eq(merged.sort(compareRank).map((i) => i.id), ['E', 'B', 'C', 'A', 'D']);
});

// ------------------------------------------------------------ Listening Together sync

const ORDER = [
  { key: 'a', duration: 100 },
  { key: 'b', duration: 50 },
  { key: 'c', duration: 30 },
];

test('sync: a late joiner lands where the others are', () => {
  const clock = { key: 'a', position: 90, playing: true, at: 0 };
  eq(sessionPositionAt(clock, 20_000, ORDER), { key: 'b', index: 1, position: 10 });
});

test('sync: a paused session does not move', () => {
  const clock = { key: 'b', position: 12, playing: false, at: 0 };
  eq(sessionPositionAt(clock, 600_000, ORDER), { key: 'b', index: 1, position: 12 });
});

test('sync: the party queue loops back to the first song', () => {
  const clock = { key: 'c', position: 25, playing: true, at: 0 };
  const pos = sessionPositionAt(clock, 10_000, ORDER); // 150 + 25 + 10 = 185 → 5 into the loop
  eq(pos.key, 'a');
  near(pos.position, 5);
});

test('sync: an unknown song falls back to the start of the queue', () => {
  const pos = sessionPositionAt({ key: 'gone', position: 3, playing: false, at: 0 }, 0, ORDER);
  eq(pos, { key: 'a', index: 0, position: 3 });
  eq(sessionPositionAt(null, 0, ORDER), null);
  eq(sessionPositionAt({ key: 'a', position: 0, playing: true, at: 0 }, 0, []), null);
});

test('sync: drift is ignored, nudged or corrected with a seek', () => {
  eq(driftCorrection(10, 10.05).action, 'none');
  const ahead = driftCorrection(10, 10.3);
  eq(ahead.action, 'nudge');
  near(ahead.rate, 1.05);
  near(driftCorrection(10.3, 10).rate, 0.95);
  const far = driftCorrection(10, 12);
  eq([far.action, far.to], ['seek', 12]);
});

test('sync: the clock offset comes from the fastest round trip', () => {
  const samples = [
    { sent: 0, server: 1050, received: 100 },
    { sent: 200, server: 1230, received: 240 },
    { sent: 500, server: 900, received: 400 }, // impossible sample, ignored
  ];
  eq(estimateClockOffset(samples), { rtt: 40, offset: 1010 });
  eq(estimateClockOffset([]), { offset: 0, rtt: Infinity });
});

// ------------------------------------------------------------ search

test('search: tokens are lowercased and accent-free', () => {
  eq(tokenize('  Café   PARTY '), ['cafe', 'party']);
});

test('search: word starts rank above substrings, every token must match', () => {
  assert(matchScore('Party Crew', ['par']) > matchScore('Departure', ['par']));
  eq(matchScore("Today's Party", ['party', 'xyz']), 0);
  assert(matchScore('Golden Hour', ['golden', 'hour']) > matchScore('Golden Hour Remix', ['golden', 'hour']));
});

test('search: highlight ranges merge and sort', () => {
  eq(matchRanges('Golden Hour', ['go', 'hour']), [[0, 2], [7, 11]]);
  eq(matchRanges('aaaa', ['aa', 'a']), [[0, 4]]);
});

test('search: finds an artist and their songs in the mock library', () => {
  const s = createSeedState(NOW);
  const r = searchMusic(s, 'alicia');
  eq(r.artists[0]?.artist.name, 'Alicia');
  assert(r.tracks.length > 0, 'has songs');
  assert(r.tracks.every((t) => s.artists[t.artistId]?.name === 'Alicia' || normalize(t.title).includes('alicia')), 'only matching songs');
  eq(searchMusic(s, '   ').total, 0);
});

// ------------------------------------------------------------ ID3 import

const ascii = (str) => [...str].map((c) => c.charCodeAt(0));
const utf8 = (str) => [...new TextEncoder().encode(str)];
const utf16le = (str) => [0xff, 0xfe, ...[...str].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])];
const syncsafe = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const frame = (version, id, payload) => [...ascii(id), ...(version === 4 ? syncsafe(payload.length) : be32(payload.length)), 0, 0, ...payload];
const tag = (version, frames) => {
  const body = frames.flat();
  return new Uint8Array([...ascii('ID3'), version, 0, 0, ...syncsafe(body.length), ...body, 0, 0, 0, 0]);
};

test('id3: reads v2.3 text frames in three encodings and the cover', () => {
  const bytes = tag(3, [
    frame(3, 'TIT2', [3, ...utf8('Golden Hour')]),
    frame(3, 'TPE1', [0, ...ascii('Alicia')]),
    frame(3, 'TALB', [1, ...utf16le('Sunset Tapes')]),
    frame(3, 'TYER', [0, ...ascii('2026')]),
    frame(3, 'APIC', [0, ...ascii('image/png'), 0, 3, 0, 1, 2, 3, 4]),
  ]);
  const meta = parseID3(bytes.buffer);
  eq([meta.title, meta.artist, meta.album, meta.year], ['Golden Hour', 'Alicia', 'Sunset Tapes', '2026']);
  eq(meta.picture.mime, 'image/png');
  eq([...meta.picture.data], [1, 2, 3, 4]);
});

test('id3: v2.4 frame sizes are syncsafe', () => {
  const long = 'x'.repeat(150); // 151-byte frame: syncsafe and plain sizes differ
  eq(parseID3(tag(4, [frame(4, 'TIT2', [3, ...utf8(long)])])).title, long);
});

test('id3: files without a tag are ignored', () => {
  eq(parseID3(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])), null);
});

test('id3: file names fill in when there is no tag', () => {
  eq(parseFileName('03 - Nova Lane - Midnight Drive.mp3'), { artist: 'Nova Lane', title: 'Midnight Drive' });
  eq(parseFileName('my_song.wav'), { artist: null, title: 'my song' });
});

// ------------------------------------------------------------ song generator

test('synth: the same seed always gives the same song', () => {
  const a = songPlan({ genre: 'house', seed: 'test-seed-1' });
  const b = songPlan({ genre: 'house', seed: 'test-seed-1' });
  eq([a.bpm, a.bars, a.root, a.mode, a.progression], [b.bpm, b.bars, b.root, b.mode, b.progression]);
});

test('synth: every genre makes a 30 s to 6 min song full of notes', () => {
  for (const genre of Object.keys(GENRES)) {
    const spec = { genre, seed: `len-${genre}` };
    const plan = songPlan(spec);
    const d = songDuration(spec);
    assert(d >= 30 && d <= 360, `${genre}: ${d.toFixed(1)} s`);
    let events = 0;
    for (let step = 0; step < plan.totalSteps; step++) events += eventsForStep(plan, step).length;
    assert(events > 100, `${genre}: ${events} notes`);
  }
  eq(eventsForStep(songPlan({ genre: 'pop', seed: 'x' }), -1), []);
});

test('synth: mock song lengths match what the generator plays', () => {
  const s = createSeedState(NOW);
  const withSynth = Object.values(s.tracks).filter((t) => t.synth);
  assert(withSynth.length >= 20, `${withSynth.length} generated songs`);
  for (const t of withSynth) near(t.duration, songDuration(t.synth), 0.01, t.title);
});

// ------------------------------------------------------------ library actions

test('library: the mock data covers every view', () => {
  const s = createSeedState(NOW);
  const titles = sel.playlists(s).map((p) => p.title);
  for (const t of ['Favorites', 'Energetic', "Today's Party"]) assert(titles.includes(t), `playlist ${t}`);
  assert(sel.artistsInLibrary(s).some((a) => a.artist.name === 'Alicia'), 'artist Alicia');
  assert(sel.artistsInLibrary(s).length >= 5, 'at least 5 artists');
  assert(sel.albumsInLibrary(s).length >= 2, 'albums');
});

test('library: a new playlist is solo until members are added', () => {
  const { store, actions } = fresh();
  const id = actions.createPlaylist({ title: 'Late night' });
  const p = store.get().playlists[id];
  eq([p.title, p.ownerId, p.memberIds, p.items.length], ['Late night', store.get().meId, [store.get().meId], 0]);
  eq(store.get().playlistOrder[0], id);
});

test('library: adding songs skips ones already in the playlist', () => {
  const { store, actions } = fresh();
  const [t1, t2] = store.get().libraryIds;
  const id = actions.createPlaylist({ title: 'Mix' });
  eq(actions.addToPlaylist(id, [t1, t2, t1]), 2);
  eq(actions.addToPlaylist(id, [t1]), 0);
  eq(order(store.get(), id), [t1, t2]);
});

test('library: moving a song changes only its rank', () => {
  const { store, actions } = fresh();
  const [t1, t2, t3] = store.get().libraryIds;
  const id = actions.createPlaylist({ title: 'Mix' });
  actions.addToPlaylist(id, [t1, t2, t3]);
  const before = playlistItems(store.get(), id);
  actions.moveItem(id, before[2].id, 0);
  eq(order(store.get(), id), [t3, t1, t2]);
  const after = playlistItems(store.get(), id);
  eq(after.filter((i) => i.id !== before[2].id).map((i) => i.rank), [before[0].rank, before[1].rank]);
});

test('library: removing a song can be undone in place', () => {
  const { store, actions } = fresh();
  const pid = 'pl_party';
  const before = order(store.get(), pid);
  const item = playlistItems(store.get(), pid)[3];
  const removed = actions.removeFromPlaylist(pid, item.id);
  eq(order(store.get(), pid).length, before.length - 1);
  actions.restorePlaylistItem(pid, removed);
  eq(order(store.get(), pid), before);
});

test('library: deleting a playlist can be undone in place', () => {
  const { store, actions } = fresh();
  const orderBefore = store.get().playlistOrder.slice();
  const snapshot = actions.deletePlaylist('pl_party');
  assert(!store.get().playlists.pl_party, 'deleted');
  actions.restorePlaylist(snapshot);
  eq(store.get().playlistOrder, orderBefore);
  eq(store.get().sessions.pl_party?.listeners, snapshot.session?.listeners);
});

test('library: importing from a channel dedupes by message', () => {
  const { store, actions } = fresh();
  const ids = store.get().messages.ch_lofi.filter((m) => m.kind === 'audio').map((m) => m.id);
  assert(ids.length >= 2, 'channel has audio');
  const libBefore = store.get().libraryIds.length;
  const first = actions.importFromChat('ch_lofi', ids);
  const second = actions.importFromChat('ch_lofi', ids);
  eq(second.added, []);
  eq(second.trackIds, first.trackIds);
  eq(store.get().libraryIds.length, libBefore + first.added.length);
});

test('library: a song played from a chat is reused when imported later', () => {
  const { store, actions } = fresh();
  const audio = store.get().messages.ch_synth.filter((m) => m.kind === 'audio');
  const msg = audio.find((m) => !sel.trackForMessage(store.get(), 'ch_synth', m.id));
  assert(msg, 'a song not yet in Music');
  const [played] = actions.messageTracks('ch_synth', [msg.id]);
  assert(!store.get().libraryIds.includes(played), 'playing does not import');
  const { added } = actions.importFromChat('ch_synth', [msg.id]);
  eq(added, [played]);
});

test('library: new members join the playlist and its group chat', () => {
  const { store, actions } = fresh();
  const groupId = store.get().playlists.pl_party.groupId;
  const messagesBefore = store.get().messages[groupId].length;
  eq(actions.addMembers('pl_party', ['u_dan', 'u_dan', 'u_nobody']), ['u_dan']);
  assert(store.get().playlists.pl_party.memberIds.includes('u_dan'), 'playlist member');
  assert(store.get().chats[groupId].memberIds.includes('u_dan'), 'group member');
  const last = store.get().messages[groupId].at(-1);
  eq([last.kind, store.get().messages[groupId].length], ['service', messagesBefore + 1]);
});

test('library: songs added to a shared playlist are announced in its group', () => {
  const { store, actions } = fresh();
  const groupId = store.get().playlists.pl_party.groupId;
  const inParty = new Set(order(store.get(), 'pl_party'));
  const newTrack = store.get().libraryIds.find((id) => !inParty.has(id));
  eq(actions.addToPlaylist('pl_party', [newTrack]), 1);
  const last = store.get().messages[groupId].at(-1);
  assert(last.kind === 'service' && last.text.includes(store.get().tracks[newTrack].title), last.text);
});

// ------------------------------------------------------------ store + formatting

test('store: watchers fire only when their slice changes', () => {
  const store = createStore({ a: 1, b: 1 });
  const seen = [];
  store.watch((s) => s.a, (value, previous) => seen.push([value, previous]));
  store.set((s) => ({ ...s, b: 2 }));
  store.set((s) => s);
  store.set((s) => ({ ...s, a: 5 }));
  eq(seen, [[5, 1]]);
});

test('format: times and totals', () => {
  eq([formatTime(0), formatTime(61.9), formatTime(3661), formatTime(NaN), formatTime(-4)], ['0:00', '1:01', '1:01:01', '0:00', '0:00']);
  eq([formatTotal(20), formatTotal(2220), formatTotal(3600), formatTotal(3900)], ['1 min', '37 min', '1 h', '1 h 5 min']);
});

test('format: counts, plurals and names', () => {
  eq([plural(1, 'song'), plural(2, 'song'), plural(3, 'person', 'people')], ['1 song', '2 songs', '3 people']);
  eq([formatCount(999), formatCount(1000), formatCount(1500), formatCount(48200), formatCount(2_500_000)], ['999', '1K', '1.5K', '48K', '2.5M']);
  eq(
    [joinNames([]), joinNames(['Maya']), joinNames(['Maya', 'Leo']), joinNames(['Maya', 'Leo', 'Nora']), joinNames(['A', 'B', 'C', 'D', 'E'])],
    ['', 'Maya', 'Maya and Leo', 'Maya, Leo and Nora', 'A, B and 3 others'],
  );
  eq([initials('Maya Chen'), initials('Alicia'), initials(''), firstName('  Leo Okafor ')], ['MC', 'A', '?', 'Leo']);
});

test('format: day labels for the chat list', () => {
  const at = (d, h = 12) => new Date(2026, 11, d, h).getTime();
  eq([dayLabel(at(13, 1), NOW), dayLabel(at(12, 23), NOW), dayLabel(at(3), NOW)], ['Today', 'Yesterday', 'Dec 3']);
  eq(normalize('  Café Ünïcode '), 'cafe unicode');
});
