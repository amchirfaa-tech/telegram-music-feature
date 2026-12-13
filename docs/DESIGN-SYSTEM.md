# Design system

## Direction

**Native first.** Music should feel like it always belonged in Telegram, so the tab uses Telegram for Android's 2025 language as it is: Roboto, the floating tab bar, white cards on light grey by day, black with dark grey cards by night, Telegram blue for actions, bottom sheets, bulletins and avatar gradients.

**One bold element.** The playlist player's top half, the *stage*, is the only loud surface. Its colours come from the playlist cover, a soft glow behind the cover breathes with the music, and members' avatars drift around it, glowing green while they listen. Everything around the stage stays quiet so the social moment carries the screen.

All tokens live in [`styles/tokens.css`](../styles/tokens.css); night overrides sit under `[data-theme='dark']`.

## Colour

| Token | Day | Night | Use |
| --- | --- | --- | --- |
| `--bg` | `#F1F2F6` | `#000000` | Screen background |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Cards, lists, sheets, the tracklist panel |
| `--surface-2` | `#F2F3F7` | `#2C2C2E` | Fields, segmented controls, post audio blocks |
| `--surface-3` | `#E6E8EE` | `#3A3A3C` | Image placeholders |
| `--text` | `#000000` | `#FFFFFF` | Primary text |
| `--text-2` | `#6D6D72` | `#8E8E93` | Secondary text, metadata |
| `--text-3` | `#8A8A8F` | `#7C7C80` | Chevrons, drag handles, unchecked controls (not text) |
| `--accent` | `#2A86DD` | `#4DA3F5` | Icons, indicators, switches, sliders (not text) |
| `--accent-strong` | `#1F74C9` | `#2B77CC` | Filled buttons and badges with white text |
| `--accent-text` | `#1B6FC6` | `#6CB4F7` | Links, text buttons, the selected tab label |
| `--online` | `#3EC155` | `#4BD566` | Live dots and listening rings |
| `--online-text` | `#1F7A34` | `#5FD877` | "Live now" text |
| `--danger` | `#D93A3F` | `#FF5C5C` | Destructive actions |
| `--bubble-in` / `--bubble-out` | `#FFFFFF` / `#EEFFDE` | `#1F1F22` / `#2B5278` | Chat bubbles |

**Contrast** (WCAG 2.2, computed from the tokens):

| Pair | Day | Night | Requirement |
| --- | --- | --- | --- |
| `--text-2` on `--surface` | 5.2:1 | 5.2:1 | 4.5:1 text |
| `--text-2` on `--bg` | 4.6:1 | 6.4:1 | 4.5:1 text |
| `--accent-text` on `--surface` | 5.1:1 | 7.7:1 | 4.5:1 text |
| White on `--accent-strong` | 4.8:1 | 4.6:1 | 4.5:1 text |
| `--online-text` on `--surface` | 5.4:1 | 10:1 | 4.5:1 text |
| `--text-3` on `--surface` | 3.4:1 | 4.1:1 | 3:1 non-text |

**Stage palette.** Generated from the cover's two hues (`artPalette` in `src/ui/art.js`): a dark base `hsl(h1 46% 14%)`, three glows (`c1`, `c2`, `c3`) at 40 to 52 % lightness, and a highlight `hsl(h2 90% 66%)` for the visualizer. A black scrim (34 % at the top, 62 % at the bottom) sits under the white text and controls. The palette cross-fades in 700 ms when the song changes.

## Type

Roboto 400, 500 and 700, one family throughout.

| Token | Size | Use |
| --- | --- | --- |
| `--fs-display` | 24 | Tab titles, hero titles |
| `--fs-large` | 22 | Reserved |
| `--fs-heading` | 20 | App bar and sheet titles, the stage's song title |
| `--fs-title` | 17 | Chat titles, the stage header |
| `--fs-body` | 16 | List titles, inputs |
| `--fs-label` | 15 | Buttons, card titles, messages |
| `--fs-secondary` | 14 | Subtitles, small buttons |
| `--fs-meta` | 13 | Metadata, times |
| `--fs-caption` | 12 | Tab labels, badges |

Line height is 1.35 for interface text and 1.45 for paragraphs. Times use tabular figures.

## Shape and spacing

- Spacing on a 4 px grid: 4, 8, 12, 16, 20, 24.
- Radii: 8 and 12 for small controls, 16 for menus and rows, 20 for cards, 26 for sheet tops, pill for chips and the tab bar.
- Covers get radii in proportion to their size: 10 at 44 px (rows), 18 at 140 px (shelf), 22 on the stage.
- Elevation is two shadows: `--shadow-1` for cards and `--shadow-float` for the tab bar, mini player and dragged rows.

## Motion

- One easing, `cubic-bezier(.23, 1, .32, 1)`, at 160, 240 and 320 ms.
- Pushing a screen slides it in from the right in 320 ms while the previous one moves 22 % left and dims.
- Sheets rise in 340 ms and close in 260 ms; menus scale from 86 % in 220 ms.
- Bubbles drift on two sine waves per axis (about ±10 px), pulse with the music level (up to 16 % larger), and a new member's bubble flies in from the Add member button.
- New songs flash the accent tint for 2.4 s.
- With reduced motion, transitions are instant, bubbles stay still and the visualizer draws a single frame.

## The split player

```
┌──────────────────────────────┐  status bar (light icons)
│ ←      Today's Party       ⋮ │  44 px header, members line below the title
│ [+ Add member] [Group chat 3] [Together] │  36 px pills, one row
│  (MC)                  (LO)  │
│  (NH)    ┌────────┐    (ST)  │  cover: square, fills the rest, up to 224 px
│  (DM)    │ cover  │    (IN)  │  bubbles: two lanes beside the cover
│          └────────┘          │
│ Neon Rivers               ☺  │  title 20/700, "Nova Lane, added by Maya"
│ 1:09 ━━━━━━●──────────  -1:52│  seek row with times inline
│  ↺10   ⏮    ( ▶ )    ⏭   10↻ │  48 px controls, 58 px play
├──────────────────────────────┤  tracklist overlaps the stage by 22 px
│ 12 songs, 37 min  [+ Add songs]
│ ▣ Midnight Drive        (MC) ⋮ ≡
│ ▣ Golden Hour           (AR) ⋮ ≡
└──────────────────────────────┘
```

- The screen is a grid of two equal rows. The tracklist panel overlaps the stage by 22 px with 24 px top corners and a grabber, so the halves read as one object.
- Bubbles (34 to 46 px) stay between 24 px below the cover's top and 36 px above its bottom, so they never cover the pills or the song title.
- Before anything plays, the stage shows who is listening and the ways to start: **Listen together** and **Play on my own** when others are live, otherwise **Play** and **Shuffle**.
- Below 400 px wide the listening-mode pill hides its label but keeps its accessible name.

## Components

| Component | Spec |
| --- | --- |
| Tab bar | Floating pill, 64 px, 12 px from the sides and 22 px from the bottom, 4 items; the active item gets a tinted pill |
| Mini player | 56 px card above the tab bar: cover, title, artist, play/pause, next, a 2 px progress line |
| List card and cell | 20 px radius; cells 52 to 56 px with 16 px insets; dividers inset to the text |
| Track row | 44 px cover, title and artist, optional "added by" avatar, ⋮ menu and drag handle; the current song gets a tint and equalizer bars |
| Shelves | Playlist cards with 140 px covers, live and member badges; artist avatars at 76 px |
| Album grid | Two columns, square covers |
| Bottom sheet | Grabber, title, optional subtitle, close button, scrolling body, optional footer |
| Popup menu | 210 to 290 px wide, 48 px items, separators |
| Bulletin | Dark rounded bar above the tab bar with an icon or avatar, text and an action (Undo, Open, View) |
| Buttons | Primary (filled), tonal, text and ghost; 44 px, 36 px small, 50 px full width |
| Stage controls | Pills on frosted glass, white play button, white seek slider, reaction bar with six emoji |
| Pinned player (chat) | 54 px row under the chat header: play/join, what is playing, who is listening, open player |

**States.** Hover shows a 9 % wash of the current colour; press shows a ripple; keyboard focus shows a 2 px accent outline (white on the stage); disabled is 42 % opacity; selected is an accent tint with a 2 px ring.

## Icons

Original 24 px line icons drawn for this prototype at a Telegram-like weight (1.9 px stroke, round caps), with filled shapes for play, pause and transport. They inherit `currentColor`.

## Copy

- Sentence case for everything new ("Add members", "Listen together", "Play on my own"). Existing Telegram names keep their casing ("Saved Messages", "Privacy and Security").
- Metadata joins with commas: "12 songs, 37 min", "Nova Lane, added by Maya".
- Buttons say exactly what happens, and the bulletin repeats the verb: **Add 2 songs**, then "Added to Today's Party: 2 songs from Lo-Fi Vault".
- Song titles in messages use «guillemets», as Telegram's service messages do.
- No arrows in button labels and no all-caps labels.
