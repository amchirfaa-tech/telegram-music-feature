# Architecture plan: Music tab for Telegram

This plan covers the feature, how the prototype implements it, and how it maps onto Telegram's apps and API. Section numbers are referenced from the code.

## 1. Scope

The Music tab gives every Telegram user a music library built from files they already have in Telegram, plus playlists they can share, edit together and listen to in sync.

The prototype in this repository is working, ready-to-implement code. The parts a client would port carry real logic and are unit-tested. The parts that need a server or other people are simulated locally:

| Part | In the prototype | In production |
| --- | --- | --- |
| Library, playlists, ordering, search, import rules | Real logic (`src/domain`) | Same logic on the client; state comes from the server |
| Listening Together sync math | Real, unit-tested (`src/domain/collab.js`) | Same math; the clock comes from the server |
| Other members (adding songs, reacting, joining, skipping) | Simulated by `collab.simulate` and the demo panel | Server updates |
| Audio | Procedural songs generated with Web Audio; real files from the device | Telegram documents streamed by the existing media player |
| Storage | `localStorage` for state, IndexedDB for uploaded files | Server state plus the app's local cache |

## 2. Navigation: Music replaces the Settings tab

**Problem.** In the 2025 Android layout the floating tab bar has News, Chats, Settings and Profile. Settings is reachable from both the Settings tab and the Profile tab, so one of the four most valuable positions in the app duplicates another.

**Change.** The bar becomes News, Chats, **Music**, Profile. Settings stays complete inside Profile, under the account card, so no option is lost and nothing moves inside Settings itself.

**Migration.**

- The first time the new bar appears, a small hint above Profile says "Settings moved to Profile". It disappears after a tap on Profile, on its close button, or after a few seconds.
- A new **Music** row inside Settings (badged "New") holds the feature's preferences: who can add you to playlists, showing what you listen to, downloading songs others add, and storage used by uploads.
- Deep links and shortcuts that open Settings keep working; they now open the Profile tab with Settings in view.
- Badges that used to sit on the Settings tab (for example a new login on another device) move to the Profile tab.

The prototype has a **Before / After** switch (demo panel, key **B**, or `?nav=before`) so both layouts can be compared and recorded.

**Chrome.** The mini player sits just above the tab bar on the tab roots and in chats, like Telegram's existing music bar. The full player hides the tab bar so its two halves get the whole screen.

## 3. Information architecture

```
Music tab
├── Header: Search, Add
├── All: who is listening now, playlist shelf, artist shelf, songs
├── Playlists / Artists / Albums
├── Search: songs, playlists, artists and albums in one list
├── Add music
│   ├── From your Music (inside a playlist only)
│   ├── From chats and channels: pick a chat, then its songs, with search
│   ├── From Saved Messages
│   └── From your phone
├── Playlist (split player)
│   ├── Top: player, Add member, Group chat, listening mode, members floating around the cover
│   └── Bottom: tracklist, tap to play, drag to reorder, Add songs
├── Artist and album pages
└── New playlist: name, cover emoji and colors, optional members, optional group chat

Profile
└── Settings
    └── Music: privacy, playback, storage

Chats
├── Any chat: audio messages play in place and have Add to Music
└── Group linked to a playlist: pinned player row, song cards, service messages
```

Key flows:

1. **Import from a channel.** Music, Add, From chats and channels, pick the channel, select songs (search narrows the list), Add N songs. The songs appear in Songs with a brief highlight.
2. **Start a shared playlist.** New playlist, name it, Add members, optionally Create a group chat, Create playlist. The split player opens on the new playlist.
3. **Listen together.** From the "Maya, Leo and Nora are listening" banner, the playlist's **Listen together** button, or **Join** on the pinned player in the group chat. Playback starts exactly where the others are.
4. **Talk and keep listening.** In the player, **Group chat** opens the linked group; the pinned row there shows what is playing, with play/pause and a way back to the player. Switching never stops the music and never stacks new screens: going back and forth reuses the screens already open.

## 4. Data model

The prototype's state (`src/domain/seed.js`) mirrors what the server would hold.

| Entity | Fields | Notes |
| --- | --- | --- |
| Track | `id, title, artistId, albumId, duration, art, source, addedBy, addedAt` | `source` is `{ chatId, msgId }` for songs imported from a chat (a reference to the original document, nothing is re-uploaded) or `{ file }` for uploads from the phone |
| Artist, Album | `id, name` / `id, title, artistId, year, art` | Built from ID3 tags and audio attributes; one artist per performer name |
| Library | `libraryIds: [trackId]` | Newest first |
| Playlist | `id, title, emoji, hues, ownerId, memberIds, items, groupId, listenMode, membersCanEdit, createdAt, updatedAt` | `memberIds` of 1 means a solo playlist |
| Playlist item | `id, trackId, rank, addedBy, addedAt` | `rank` is a fractional index (section 7) |
| Session | `listeners, startedBy, clock: { key, position, playing, at }` | One per playlist while someone listens together; `key` is a playlist item id |
| Chat link | `playlist.groupId` and `chat.playlistId` | Optional; a normal Telegram group |
| Settings | `invites, shareListening, autoDownload` | Under Profile, Settings, Music |

## 5. Importing music

All three sources end in the same library model, and imports are deduplicated: a song already in Music is skipped, and a song played from a chat before being imported reuses the same track.

**Channels and groups.** The chat picker lists chats that have music, with a song count. Inside a chat the list is that chat's Music media section, which already exists in the API as `messages.search` with `inputMessagesFilterMusic`; searching passes the query. Imported songs keep a reference to the message (`peer`, `msg_id`) and its document, so nothing is uploaded again and the file reference can be refreshed through the original message.

**Saved Messages.** The same filter on the user's own chat.

**The phone.** The user picks audio files. The client reads metadata locally (ID3 v2.2 to v2.4: title, artist, album, year, cover; `src/audio/id3.js`), falls back to "Artist - Title" file names, and probes the duration. In production the file is uploaded with the existing upload methods and stored as a document in the user's cloud. In the prototype it is stored in IndexedDB and played through Web Audio.

**Rules for production.** Songs from protected chats (content that cannot be saved or forwarded) can be played in place but not imported or added to a shared playlist, and the picker says why; the mock data has no protected chats. Songs from a channel the user later leaves stay playable while the document is accessible through the library reference.

## 6. Listening Together: sync model

**Session clock.** A session is one shared clock per playlist:

```
clock = { key, position, playing, at }
```

`key` is the playlist item playing, `position` is the offset in seconds at server time `at`, and `playing` says whether time is moving. The server keeps the authoritative clock and relays it; it never streams audio. Each listener streams the songs from Telegram's servers as usual, so the session costs a few bytes per change.

**Where everyone is.** Any client computes the current position from the clock with `sessionPositionAt(clock, now, order)`: elapsed time is added to the position and walked through the playlist order (item durations), looping at the end like a party queue. Because the order is recomputed from ranks, songs added or reordered by members are taken into account without any extra message. If the clock points at an item that has been removed, playback falls back to the start of the queue.

**Server time.** Clients already know their offset from server time (MTProto message ids carry the server time). `estimateClockOffset(samples)` does the same from ping samples, NTP style, keeping the sample with the shortest round trip.

**Staying in sync.** `driftCorrection(local, target)` compares the local position with the expected one:

| Drift | Action |
| --- | --- |
| Up to 80 ms | Nothing; inaudible |
| 80 to 750 ms | Change the playback rate by up to 5 % until it is caught up; inaudible for music |
| 750 ms or more | Seek |

**Control.** Everyone in the session can play, pause, seek and skip; any such action writes a new clock (last writer wins by server time). Members who are not in the session do not affect it.

- **Join:** compute the position, load that song, start at that point (`collab.join`).
- **Leave:** keep the playlist and switch to listening on your own; the others continue from the current point (`collab.leave`).
- **Solo mode:** the same playlist with your own queue. Changes others make to the playlist still update your queue live, but you don't follow their clock.
- **Reactions** are ephemeral: they are broadcast to listeners and float out of the sender's avatar, and are not stored.

**In the prototype** the other members are simulated locally, so there is no network clock to drift from. `sessionPositionAt` drives joining and leaving; `driftCorrection` and `estimateClockOffset` are the production algorithms and are covered by unit tests only.

## 7. Collaborative playlists

**Solo or shared.** A playlist is solo until it has a second member. Members are invited from contacts, subject to the invitee's privacy setting "Who can add me to playlists" (Everybody, My contacts, Nobody), which mirrors the existing group-invite privacy. When the setting blocks a direct add, the inviter gets an invite link to send instead.

**Permissions.** The owner decides whether members can add and reorder songs (on by default). Any member can add songs from all three sources, play, and listen together; members can leave; the owner can remove members and delete the playlist (with undo).

**Ordering without conflicts.** Each item has a `rank` string (base-62 fractional indexing, `src/domain/ordering.js`). Moving a song assigns it one new rank between its new neighbours; nothing else changes. Two members moving different songs at the same moment both keep their result after the merge, and equal ranks are ordered by item id, so every client shows the same order. Adding appends ranks after the last item. Ranks stay short in practice; the server can rewrite them in the rare case one grows long.

**Linked group chat.** Optional, and a normal Telegram group:

- Created with the playlist, created later from the playlist menu, or linked to an existing group the user can manage.
- Shows a pinned player row (like a pinned message) with play/pause, what is playing and who is listening, and a Join button.
- Gets service messages when someone adds songs, joins or starts listening together, and song cards with an **Add** button that adds the song to the playlist.
- Unlinking or deleting the playlist leaves the group as an ordinary group.

## 8. Client architecture

The prototype is plain ES modules with no build step and no dependencies.

```
store (immutable state, watch(selector))
  ├── actions (library.js): every change to library, playlists, members, chats, settings
  ├── player (domain/player.js): queue from a context, live-follows playlist order, MediaSession
  │     └── AudioEngine (audio/engine.js): one AudioContext, analyser, synth and file sources
  ├── collab (domain/collab.js): sessions, presence, reactions, simulated members
  └── router (core/router.js): one navigation stack per tab, slide transitions
        └── screens (ui/screens/*): built once, update from store watchers
```

- Screens subscribe only to the slices they render. Lists use a keyed reconcile with FLIP animations, so a member's reorder animates rows instead of redrawing the list.
- The player is app-level, not screen-level, which is why the group chat and the player can swap without interrupting playback.
- One `requestAnimationFrame` ticker drives the visualizer and the member bubbles, only while the player is visible, and pauses under reduced motion.
- State persists to `localStorage` (versioned schema); uploaded files go to IndexedDB.

**Mapping to Telegram for Android** (closest existing building blocks):

| Prototype | Telegram for Android |
| --- | --- |
| `domain/player.js`, `audio/engine.js` | `MediaController` and `MusicPlayerService` (queue, streaming, notification, media session) |
| Split player top half | `AudioPlayerAlert` controls, restyled as the stage |
| `mini-player.js`, pinned player in chats | `FragmentContextView` |
| Music pages and lists | `RecyclerListView` pages; `SharedMediaLayout` for a chat's music section |
| `track-row.js`, `reorder.js` | `SharedAudioCell`-style cell, `ItemTouchHelper` for drag and drop |
| `sheet.js`, `menu.js`, `toast.js` | `BottomSheet`, `ActionBarPopupWindow`, `BulletinFactory` |
| `bubbles.js`, `visualizer.js` | `AvatarsImageView` avatars; `BlobDrawable` from voice chats |
| `styles/tokens.css` | `Theme` keys for day and night |
| `ordering.js`, `collab.js` sync math | Pure functions, ported one to one |

On iOS the same split applies: the player maps to the existing `MediaManager`, the mini player to the current music bar, and the pure functions port unchanged.

## 9. API sketch

[`music-api.tl`](music-api.tl) proposes the MTProto additions in TL. Principles:

- Reuse what exists: `Document` with `documentAttributeAudio` for songs, `messages.search` with `inputMessagesFilterMusic` for browsing chats, the upload methods for files, `Updates` for changes, and privacy rules for invites.
- New objects: a library, playlists with ranked items, and a per-playlist session clock.
- New updates: playlist changes, and listening state for members.

## 10. Privacy, safety and rights

- **Invites** follow the "Who can add me to playlists" privacy rule; leaving a playlist removes access to it and to songs others uploaded into it.
- **Presence** ("3 listening", the live banner, avatars glowing) is shown only to members, and users can hide what they listen to (Settings, Music).
- **Rights.** Imported songs are references to documents the user can already access in Telegram. Protected chats cannot be imported from. Uploads from the phone are visible only to the uploader and the members of playlists they add them to.
- **Moderation.** Playlist titles and covers are user content and get the same report options as group titles.

## 11. Edge cases

| Case | Behaviour |
| --- | --- |
| Two members reorder at the same time | Both moves survive (section 7) |
| A member removes the song others are hearing | It finishes for listeners already playing it; the next song comes from the updated order |
| The source message of an imported song is deleted | The song stays if the document is still reachable; otherwise it is marked unavailable and skipped |
| The owner deletes a shared playlist | An undo bulletin for a few seconds; then members see "Playlist deleted"; the linked group stays |
| A member is removed while listening | Their session ends and playback stops on that playlist |
| The last listener leaves | The session ends; the next listener starts a new one |
| Offline | Library and playlists come from the cache; songs already downloaded play; Listening Together falls back to solo with a notice |
| Empty library or playlist | Empty states point to Add music |
| Very large playlists | Paged loading and recycled rows |
| A linked group is deleted | The playlist unlinks itself |
| Someone relied on the Settings tab | First-run hint and the Profile tab (section 2) |

## 12. Performance and accessibility

- Animation runs only when it is visible and the song is playing; with reduced motion the bubbles stand still and the visualizer draws one frame.
- Audio is scheduled ahead on the audio thread (25 ms pump, lookahead scheduling) so UI work never causes glitches.
- Every control has an accessible name. The member bubbles are a labelled list ("Maya Chen, listening now, added 3 songs"), reordering works from the keyboard with announcements, toasts are announced through a live region, sheets trap and restore focus, and hidden chrome is made inert.
- Text contrast meets WCAG AA in both themes (ratios in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)). Primary controls are 44 px or larger; compact secondary buttons (the stage pills, small text buttons, chips) are 32 to 38 px, above the WCAG 2.2 AA minimum of 24 px.

## 13. Delivery plan

1. **Library.** Music tab, imports from chats, Saved Messages and the phone, search, artist and album pages, behind a flag. Run the navigation change as an experiment against the current Settings tab.
2. **Playlists.** Solo playlists, the split player, reordering.
3. **Shared playlists.** Members, permissions, privacy rule, linked groups, service messages.
4. **Listening Together.** Session service, sync, presence, reactions.

Success measures: share of weekly users opening the Music tab, songs imported per user, shared playlists created, Listening Together sessions started, and as a guardrail, time to reach Settings from Profile compared with the old tab.
