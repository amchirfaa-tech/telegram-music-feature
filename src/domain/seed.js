// Mock data for the prototype. All people, artists, songs and channels are
// fictional. Songs carry a `synth` spec so every one of them actually plays.

import { ME, SCHEMA } from './constants.js';
import { songDuration } from '../audio/synth.js';
import { ranksAfter } from './ordering.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const USERS = [
  { id: ME, name: 'Alex Rivera', color: 5, username: 'alexrivera', phone: '+1 555 010 2026', status: 'online' },
  { id: 'u_maya', name: 'Maya Chen', color: 2, username: 'mayachen', status: 'online' },
  { id: 'u_leo', name: 'Leo Okafor', color: 1, username: 'leo.okafor', status: 'online' },
  { id: 'u_nora', name: 'Nora Haddad', color: 6, username: 'norah', status: 'online' },
  { id: 'u_sami', name: 'Sami Tesfaye', color: 3, username: 'samitesfaye', status: 'recently' },
  { id: 'u_iris', name: 'Iris Novak', color: 4, username: 'irisnovak', status: 'recently' },
  { id: 'u_omar', name: 'Omar Farouk', color: 0, username: 'omarf', status: 'recently' },
  { id: 'u_lina', name: 'Lina Park', color: 5, username: 'linapark', status: 'recently' },
  { id: 'u_dan', name: 'Daniel Mensah', color: 3, username: 'danmensah', status: 'recently' },
  { id: 'u_zoe', name: 'Zoe Martins', color: 1, username: 'zoemartins', status: 'recently' },
];

// [id, name, hue]
const ARTISTS = [
  ['a_alicia', 'Alicia', 340],
  ['a_nova', 'Nova Lane', 290],
  ['a_velvet', 'Velvet Static', 200],
  ['a_kairo', 'Kairo', 28],
  ['a_atlas', 'Midnight Atlas', 190],
  ['a_bassline', 'Bassline Union', 262],
];

// [id, title, artistId, year, art style, hues, source chat ('device' = uploaded from phone), added days ago]
const ALBUMS = [
  ['al_floor', 'Floor Theory', 'a_bassline', 2026, 'bars', [265, 320], 'gr_crew', 1],
  ['al_night', 'Night Drive', 'a_nova', 2026, 'horizon', [285, 330], 'ch_synth', 3],
  ['al_golden', 'Golden Hour', 'a_alicia', 2026, 'sun', [28, 340], 'device', 5],
  ['al_sun', 'Sun Rituals', 'a_kairo', 2025, 'rings', [22, 45], 'ch_afro', 8],
  ['al_signal', 'Signal & Noise', 'a_velvet', 2025, 'waves', [200, 165], 'ch_indie', 12],
  ['al_tide', 'Low Tide', 'a_atlas', 2026, 'tide', [210, 178], 'ch_lofi', 16],
  ['al_paper', 'Paper Hearts', 'a_alicia', 2024, 'grid', [350, 205], 'saved', 21],
];

// [id, title, albumId, genre]
const TRACKS = [
  ['t_floor', 'Floor Theory', 'al_floor', 'house'],
  ['t_strobe', 'Strobe', 'al_floor', 'house'],
  ['t_keepmoving', 'Keep Moving', 'al_floor', 'house'],
  ['t_checkout', 'Late Checkout', 'al_floor', 'house'],
  ['t_midnight', 'Midnight Drive', 'al_night', 'synthwave'],
  ['t_neon', 'Neon Rivers', 'al_night', 'synthwave'],
  ['t_citylights', 'City Lights Fade', 'al_night', 'synthwave'],
  ['t_overpass', 'Overpass', 'al_night', 'synthwave'],
  ['t_afterglow', 'Afterglow', 'al_night', 'synthwave'],
  ['t_golden', 'Golden Hour', 'al_golden', 'pop'],
  ['t_slowburn', 'Slow Burn', 'al_golden', 'lofi'],
  ['t_sunday', 'Sunday Light', 'al_golden', 'pop'],
  ['t_polaroid', 'Polaroid', 'al_golden', 'lofi'],
  ['t_honey', 'Honey & Smoke', 'al_golden', 'pop'],
  ['t_harmattan', 'Harmattan', 'al_sun', 'afro'],
  ['t_market', 'Market Day', 'al_sun', 'afro'],
  ['t_redearth', 'Red Earth', 'al_sun', 'afro'],
  ['t_rituals', 'Sun Rituals', 'al_sun', 'afro'],
  ['t_static', 'Static Bloom', 'al_signal', 'pop'],
  ['t_radio', 'Radio Silence', 'al_signal', 'pop'],
  ['t_wires', 'Wires', 'al_signal', 'house'],
  ['t_battery', 'Low Battery', 'al_signal', 'lofi'],
  ['t_lowtide', 'Low Tide', 'al_tide', 'ambient'],
  ['t_lighthouse', 'Lighthouse', 'al_tide', 'ambient'],
  ['t_drift', 'Drift', 'al_tide', 'ambient'],
  ['t_saltair', 'Salt Air', 'al_tide', 'lofi'],
  ['t_paper', 'Paper Hearts', 'al_paper', 'pop'],
  ['t_callme', 'Call Me Back', 'al_paper', 'pop'],
  ['t_daydream', 'Daydream Avenue', 'al_paper', 'lofi'],
];

const CHATS = [
  { id: 'gr_party', kind: 'group', title: "Today's Party 🎉", color: 2, emoji: '🎉', memberIds: [ME, 'u_maya', 'u_leo', 'u_nora', 'u_sami'], playlistId: 'pl_party', unread: 3 },
  { id: 'saved', kind: 'saved', title: 'Saved Messages' },
  { id: 'ch_lofi', kind: 'channel', title: 'Lo-Fi Vault', color: 4, subscribers: 48200 },
  { id: 'u_maya', kind: 'private', title: 'Maya Chen', userId: 'u_maya', preview: 'see you at 8! bring the speaker 🔊', previewAgo: 38 * MIN, unread: 1 },
  { id: 'ch_synth', kind: 'channel', title: 'Synthwave Station', color: 2, subscribers: 21700 },
  { id: 'gr_crew', kind: 'group', title: 'Party Crew', color: 6, members: 214 },
  { id: 'ch_afro', kind: 'channel', title: 'Afro Grooves Daily', color: 1, subscribers: 93400 },
  { id: 'u_leo', kind: 'private', title: 'Leo Okafor', userId: 'u_leo', preview: 'Strobe is the opener, trust me', previewAgo: 5 * HOUR },
  { id: 'ch_indie', kind: 'channel', title: 'Indie Finds', color: 3, subscribers: 12900 },
  { id: 'u_iris', kind: 'private', title: 'Iris Novak', userId: 'u_iris', preview: 'Road trip playlist is perfect', previewAgo: 2 * DAY },
];

// Music sections of channels, groups and Saved Messages.
// [title, performer, genre, libraryTrackId?]
const CATALOG = {
  ch_lofi: [
    ['Low Tide', 'Midnight Atlas', 'ambient', 't_lowtide'],
    ['Rainy Window', 'Hana Ito', 'lofi'],
    ['Lighthouse', 'Midnight Atlas', 'ambient', 't_lighthouse'],
    ['Tea at Dusk', 'Hana Ito', 'lofi'],
    ['Drift', 'Midnight Atlas', 'ambient', 't_drift'],
    ['Snowfall', 'Glass Harbor', 'ambient'],
    ['Salt Air', 'Midnight Atlas', 'lofi', 't_saltair'],
    ['Late Bus Home', 'Cloud Nine Tapes', 'lofi'],
    ['Paper Lanterns', 'Hana Ito', 'lofi'],
  ],
  ch_synth: [
    ['Midnight Drive', 'Nova Lane', 'synthwave', 't_midnight'],
    ['Night Circuit', 'Vector Sun', 'synthwave'],
    ['Neon Rivers', 'Nova Lane', 'synthwave', 't_neon'],
    ['City Lights Fade', 'Nova Lane', 'synthwave', 't_citylights'],
    ['Laser Bloom', 'Vector Sun', 'synthwave'],
    ['Overpass', 'Nova Lane', 'synthwave', 't_overpass'],
    ['Arcade Hearts', 'Pixel Coast', 'synthwave'],
    ['Afterglow', 'Nova Lane', 'synthwave', 't_afterglow'],
  ],
  ch_afro: [
    ['Harmattan', 'Kairo', 'afro', 't_harmattan'],
    ['Palm Wine', 'Amara Dune', 'afro'],
    ['Market Day', 'Kairo', 'afro', 't_market'],
    ['Rainmaker', 'Tunde & The Tides', 'afro'],
    ['Red Earth', 'Kairo', 'afro', 't_redearth'],
    ['Coastline Nights', 'Amara Dune', 'afro'],
    ['Sun Rituals', 'Kairo', 'afro', 't_rituals'],
  ],
  ch_indie: [
    ['Static Bloom', 'Velvet Static', 'pop', 't_static'],
    ['Northern Line', 'The Lanterns', 'pop'],
    ['Radio Silence', 'Velvet Static', 'pop', 't_radio'],
    ['Small Rooms', 'The Lanterns', 'pop'],
    ['Wires', 'Velvet Static', 'house', 't_wires'],
    ['Coastline', 'June Harbor', 'pop'],
    ['Low Battery', 'Velvet Static', 'lofi', 't_battery'],
  ],
  gr_crew: [
    ['Floor Theory', 'Bassline Union', 'house', 't_floor'],
    ['Lights Out', 'DJ Mirage', 'house'],
    ['Strobe', 'Bassline Union', 'house', 't_strobe'],
    ['Keep Moving', 'Bassline Union', 'house', 't_keepmoving'],
    ['Last Call', 'DJ Mirage', 'house'],
    ['Late Checkout', 'Bassline Union', 'house', 't_checkout'],
    ['Afterparty', 'Bassline Union', 'house'],
  ],
  saved: [
    ['Paper Hearts', 'Alicia', 'pop', 't_paper'],
    ['Sunset Jam', null, 'lofi'],
    ['Call Me Back', 'Alicia', 'pop', 't_callme'],
    ['Morning Pages', 'Glass Harbor', 'ambient'],
    ['Daydream Avenue', 'Alicia', 'lofi', 't_daydream'],
    ['Rooftop Session', 'The Lanterns', 'pop'],
  ],
};

function makePlaylist(id, title, emoji, hues, refs, { ownerId = ME, memberIds = [ME], groupId = null, createdAt }) {
  const ranks = ranksAfter(null, refs.length);
  const items = refs.map((ref, i) => {
    const [trackId, addedBy] = Array.isArray(ref) ? ref : [ref, ownerId];
    return { id: `${id}_i${i + 1}`, trackId, rank: ranks[i], addedBy, addedAt: createdAt + i * 11 * MIN };
  });
  return { id, title, emoji, hues, ownerId, memberIds, items, groupId, listenMode: 'together', membersCanEdit: true, createdAt, updatedAt: createdAt };
}

export function createSeedState(now = Date.now(), { theme = 'light' } = {}) {
  const users = Object.fromEntries(USERS.map((u) => [u.id, { ...u }]));
  const artists = Object.fromEntries(ARTISTS.map(([id, name, hue]) => [id, { id, name, hue }]));
  const albums = {};
  const tracks = {};
  const libraryIds = [];

  for (const [id, title, artistId, year, style, hues, source, daysAgo] of ALBUMS) {
    albums[id] = { id, title, artistId, year, art: { style, seed: id, hues } };
    const albumTracks = TRACKS.filter((t) => t[2] === id);
    albumTracks.forEach(([trackId, trackTitle, , genre], i) => {
      const synth = { seed: trackId, genre };
      tracks[trackId] = {
        id: trackId,
        title: trackTitle,
        artistId,
        albumId: id,
        no: i + 1,
        duration: songDuration(synth),
        synth,
        file: null,
        art: null,
        source: source === 'device' ? { kind: 'device' } : { kind: 'chat', chatId: source, msgId: null },
        addedAt: now - daysAgo * DAY - i * 3 * MIN,
        addedBy: ME,
      };
      libraryIds.push(trackId);
    });
  }

  const chats = {};
  for (const chat of CHATS) {
    const { previewAgo, ...rest } = chat;
    chats[chat.id] = { ...rest, previewAt: previewAgo ? now - previewAgo : null };
  }

  const messages = {};
  for (const [chatId, list] of Object.entries(CATALOG)) {
    messages[chatId] = list.map(([title, performer, genre, trackId], i) => {
      const msgId = i + 1;
      const synth = trackId ? tracks[trackId].synth : { seed: `${chatId}:${title}`, genre };
      const duration = trackId ? tracks[trackId].duration : songDuration(synth);
      if (trackId && tracks[trackId].source.chatId === chatId) tracks[trackId].source.msgId = msgId;
      return {
        id: msgId,
        kind: 'audio',
        from: chatId === 'saved' ? ME : null,
        date: now - (list.length - i) * 9 * HOUR - 2 * DAY,
        audio: { title, performer, genre, synth, duration, size: Math.round(duration * 40_000) },
      };
    });
  }

  const partyStart = now - 26 * HOUR;
  messages.gr_party = [
    { id: 1, kind: 'service', text: 'Alex created the group «Today\'s Party 🎉»', date: partyStart },
    { id: 2, kind: 'service', text: 'Alex linked the playlist «Today\'s Party»', date: partyStart + MIN },
    { id: 3, kind: 'text', from: 'u_maya', text: 'Party starts at 8! Drop your favourite songs in the playlist 🎶', date: now - 5 * HOUR },
    { id: 4, kind: 'track', from: 'u_leo', trackId: 't_strobe', text: 'this one opens the night', date: now - 4.8 * HOUR },
    { id: 5, kind: 'text', from: 'u_sami', text: 'Market Day is going in, no debate 😄', date: now - 4.5 * HOUR },
    { id: 6, kind: 'service', text: 'Sami added 2 songs to the playlist', date: now - 4.4 * HOUR },
    { id: 7, kind: 'text', from: 'u_nora', text: 'who added Honey & Smoke? obsessed', date: now - 3 * HOUR },
    { id: 8, kind: 'text', from: ME, text: 'guilty 🙋', date: now - 2.9 * HOUR },
    { id: 9, kind: 'text', from: 'u_maya', text: 'Listening together now, jump in!', date: now - 6 * MIN },
    { id: 10, kind: 'service', text: 'Maya started Listening Together', date: now - 6 * MIN },
  ];

  const playlists = {
    pl_party: makePlaylist(
      'pl_party',
      "Today's Party",
      '🎉',
      [268, 312],
      [
        ['t_midnight', 'u_maya'],
        ['t_golden', ME],
        ['t_strobe', 'u_leo'],
        ['t_market', 'u_sami'],
        ['t_neon', 'u_maya'],
        ['t_callme', 'u_nora'],
        ['t_floor', 'u_leo'],
        ['t_harmattan', 'u_sami'],
        ['t_honey', ME],
        ['t_keepmoving', 'u_leo'],
        ['t_static', 'u_nora'],
        ['t_afterglow', 'u_maya'],
      ],
      { memberIds: [ME, 'u_maya', 'u_leo', 'u_nora', 'u_sami'], groupId: 'gr_party', createdAt: partyStart },
    ),
    pl_fav: makePlaylist(
      'pl_fav',
      'Favorites',
      '❤️',
      [350, 15],
      ['t_golden', 't_midnight', 't_static', 't_harmattan', 't_lowtide', 't_neon', 't_paper', 't_lighthouse'],
      { createdAt: now - 40 * DAY },
    ),
    pl_energy: makePlaylist(
      'pl_energy',
      'Energetic',
      '⚡',
      [34, 8],
      ['t_floor', 't_strobe', 't_wires', 't_keepmoving', 't_market', 't_callme', 't_overpass'],
      { createdAt: now - 30 * DAY },
    ),
    pl_focus: makePlaylist(
      'pl_focus',
      'Focus Flow',
      '🌙',
      [222, 252],
      ['t_lowtide', 't_drift', 't_saltair', 't_slowburn', 't_daydream', 't_polaroid'],
      { createdAt: now - 25 * DAY },
    ),
    pl_road: makePlaylist(
      'pl_road',
      'Road Trip',
      '🚗',
      [188, 150],
      [['t_overpass', ME], ['t_sunday', 'u_iris'], ['t_radio', 'u_omar'], ['t_redearth', 'u_iris'], ['t_citylights', ME], ['t_paper', 'u_omar']],
      { memberIds: [ME, 'u_iris', 'u_omar'], createdAt: now - 12 * DAY },
    ),
  };

  return {
    schema: SCHEMA,
    meId: ME,
    users,
    artists,
    albums,
    tracks,
    libraryIds: libraryIds.sort((a, b) => tracks[b].addedAt - tracks[a].addedAt),
    playlists,
    playlistOrder: ['pl_party', 'pl_fav', 'pl_energy', 'pl_focus', 'pl_road'],
    chats,
    chatOrder: CHATS.map((c) => c.id),
    messages,
    sessions: {
      pl_party: {
        listeners: ['u_maya', 'u_leo', 'u_nora'],
        startedBy: 'u_maya',
        clock: { key: 'pl_party_i5', position: 41, playing: true, at: now - 20_000 },
      },
    },
    settings: { invites: 'contacts', shareListening: true, autoDownload: true },
    ui: { theme, navMode: 'after', seenSettingsHint: false },
  };
}
