# Music tab for Telegram, working prototype

A design proposal for Telegram, built as working code. Telegram already carries a lot of people's music in channels, groups and Saved Messages, so this adds a **Music** tab that turns those files into a real library. It also adds **collaborative playlists**: friends add songs together, listen in sync, and can talk in an optional linked group chat.

Try it live at [amchirfaa-tech.github.io/telegram-music-feature](https://amchirfaa-tech.github.io/telegram-music-feature/). It works best in a desktop browser, where the demo panel sits beside the phone. On a phone it fills the screen.

> Concept for a design contest entry. Not an official Telegram app. All people, chats, channels and songs are fictional, and every song is generated live in the browser, so nothing copyrighted ships with the prototype.

## What it shows

| Brief | Where to see it |
| --- | --- |
| Settings is redundant as a tab, Music takes its place and Settings stays in Profile | Bottom navigation; switch **Before / After** in the demo panel or press **B** |
| Music tab with Search, an **Add** button and All, Playlists, Artists, Albums | Music tab |
| Add from channels and groups, Saved Messages or the phone | **Add** on the Music tab, or **Add songs** in any playlist |
| Playlist view as a 50/50 split: player on top, tracklist below | Open **Today's Party** |
| Play/pause, seek back/forward 10 s, previous/next | Player top half |
| Add member and Go to group chat, without stopping playback | Pills under the player header |
| Member avatars floating around the cover | Any shared playlist |
| Tap a song to play it, drag to reorder | Tracklist (keyboard: focus a handle, then Arrow Up/Down) |
| Solo or collaborative, members add and reorder | **New playlist**, **Add member**, playlist menu |
| Listen together in sync, or on your own | **Listen together** / **Play on my own**, the mode pill |
| Optional linked group chat with seamless switching | **Group chat** pill, then the pinned player row in the chat |
| Day and night themes | Demo panel or press **T** |

## Run it

No build step and no dependencies: it is plain HTML, CSS and ES modules. Serve the folder with any static server and open http://localhost:5173.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/serve.ps1
```

Alternatives: `npx serve -l 5173 .` (Node) or `python -m http.server 5173`. Opening `index.html` straight from disk does not work, because browsers block ES modules on `file://`.

On a desktop browser the app runs inside a phone frame with a demo panel beside it. On a phone (under 640 px wide) it fills the screen.

### Demo controls

The panel next to the phone drives what a recording needs:

- **Theme**: Day / Night.
- **Bottom navigation**: Before (today's Settings tab) / After (Music tab).
- **Others in Today's Party**: a member adds a song, reacts, joins, or skips for everyone.
- **Jump to**: Music tab, Today's Party, its group chat, Add music, Profile, New playlist.
- **Reset demo**: back to the mock data.

Keyboard: **Space** play/pause, **← →** seek 10 s, **N / P** next/previous, **T** theme, **B** before/after, **Esc** back.

URL options, handy for scripted takes:

| Option | Effect |
| --- | --- |
| `?reset` | Start again from the mock data |
| `?theme=dark` / `?theme=light` | Night or day theme |
| `?nav=before` / `?nav=after` | Today's navigation or the proposal |
| `?tab=music` | First tab: `news`, `chats`, `music`, `profile` (or `settings` with `nav=before`) |
| `?open=pl_party` | Open a playlist on start |

## Tests

36 unit tests cover the logic a Telegram client would port: playlist ordering, Listening Together sync math, search, ID3 import, the song generator, the library actions and formatting.

- Online: open the [live test page](https://amchirfaa-tech.github.io/telegram-music-feature/tests/)
- In a browser: serve the folder and open http://localhost:5173/tests/
- In Node 18+: `npm test`

## Project layout

```
index.html              app shell: phone frame, status bar, overlay layers
styles/                 tokens.css (day/night), base.css, components.css, screens.css
src/main.js             bootstrap: store, audio, player, collaboration, router, chrome
src/core/               store, router, DOM helpers, persistence, IndexedDB, ticker
src/domain/             library model and actions, ordering, search, player, collab, import, seed data
src/audio/              Web Audio engine, procedural song generator, instruments, ID3 reader
src/ui/                 icons, generated art, components, flows (sheets and menus), screens
src/presenter/          the demo panel beside the phone
tests/                  unit tests (browser page and Node runner)
docs/                   architecture, design system, API sketch
scripts/serve.ps1       zero-dependency static server for Windows
```

## Documentation

- [Architecture plan](docs/ARCHITECTURE.md): navigation change, data model, import pipeline, Listening Together sync, collaboration, mapping to the Telegram apps, privacy, edge cases, delivery plan.
- [Design system](docs/DESIGN-SYSTEM.md): tokens for both themes with contrast ratios, type, motion, components, the split-player spec, copy rules.
- [API sketch](docs/music-api.tl): proposed MTProto types, methods and updates in TL.

## Contest rules

The rules were not available while building this. The prototype follows the requirements Telegram published for its design contests on the official contest channel (t.me/contest): an implementation-ready concept, working code, **day and night themes**, and a demo video, which is planned as the next step.

## Browser support

Current Chrome, Edge, Safari and Firefox. Uses ES modules, Web Audio, IndexedDB, `inert`, `color-mix()` and `overflow: clip`. Sound starts after the first tap, as browsers require.
