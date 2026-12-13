// Cross-screen interaction flows: the Add sheet, member picker, track and
// playlist menus, listening mode, group linking, rename. Screens call these so
// every entry point behaves (and is worded) the same way.

import { h, cx } from '../core/dom.js';
import { icon } from './icons.js';
import { openSheet } from './components/sheet.js';
import { openMenu } from './components/menu.js';
import { toast } from './components/toast.js';
import { avatar, cover, cell, tintIcon, toggle, button, emptyState } from './components/common.js';
import { sel } from '../domain/library.js';
import { importFiles } from '../domain/import.js';
import { plural, joinNames, firstName, normalize } from '../core/format.js';
import { PLAYLIST_EMOJI } from '../domain/constants.js';

const TINTS = { library: '#8C6CF2', chats: '#3A95E8', saved: '#2FB1D9', device: '#F08A35' };

// ------------------------------------------------------------------ Add music

export function openAddMusic(app, { playlistId = null } = {}) {
  const s = app.store.get();
  const playlist = playlistId ? s.playlists[playlistId] : null;
  const origin = app.router.top();
  const options = [
    playlist && {
      icon: 'music',
      tint: TINTS.library,
      title: 'From your Music',
      subtitle: 'Songs already in your library',
      run: () => app.router.push('track-picker', { source: 'library', playlistId, origin }),
    },
    {
      icon: 'channel',
      tint: TINTS.chats,
      title: 'From chats and channels',
      subtitle: 'Browse or search any chat’s Music section',
      run: () => app.router.push('source-chats', { playlistId, origin }),
    },
    {
      icon: 'bookmark',
      tint: TINTS.saved,
      title: 'From Saved Messages',
      subtitle: 'Audio files you saved for later',
      run: () => app.router.push('track-picker', { source: 'saved', playlistId, origin }),
    },
    {
      icon: 'phone',
      tint: TINTS.device,
      title: 'From your phone',
      subtitle: 'Upload audio files stored on this device',
      run: () => startDeviceImport(app, { playlistId }),
    },
  ].filter(Boolean);

  openSheet({
    title: playlist ? `Add to ${playlist.title}` : 'Add music',
    subtitle: playlist && sel.isShared(s, playlistId) ? 'Everyone in the playlist will see what you add.' : 'Songs stay linked to their original messages.',
    className: 'sheet--add',
    body: (sheet) =>
      h(
        'div',
        { class: 'sheet-list' },
        options.map((o) =>
          cell({
            leading: tintIcon(o.icon, o.tint, 42),
            title: o.title,
            subtitle: o.subtitle,
            onClick: () => {
              sheet.close('pick');
              o.run();
            },
          }),
        ),
      ),
  });
}

export function startDeviceImport(app, { playlistId = null } = {}) {
  const input = document.getElementById('file-input');
  input.value = '';
  input.onchange = async () => {
    const files = [...(input.files || [])];
    if (!files.length) return;
    const bulletin = toast({ title: 'Uploading to your cloud', text: `${plural(files.length, 'file')}`, progress: 0 });
    try {
      const ids = await importFiles(files, {
        actions: app.actions,
        playlistId,
        onProgress: (done, total, fraction) => bulletin?.update({ progress: fraction, text: `${Math.min(total, done + 1)} of ${total}` }),
      });
      if (!ids.length) {
        bulletin?.update({ title: 'Nothing to add', text: 'Choose MP3, M4A, WAV, OGG or FLAC files.', done: true, iconName: 'info' });
        return;
      }
      const where = playlistId ? app.store.get().playlists[playlistId]?.title : 'Music';
      bulletin?.update({ title: 'Upload complete', text: `${plural(ids.length, 'song')} added to ${where}`, done: true, iconName: 'check' });
      app.highlightTracks?.(ids);
    } catch (err) {
      console.error(err);
      bulletin?.update({ title: 'Upload failed', text: 'Check the file and try again.', done: true, iconName: 'info' });
    }
  };
  input.click();
}

// ------------------------------------------------------------------ People

export function openContactPicker(app, { title, subtitle, exclude = [], confirm = (n) => (n ? `Add ${plural(n, 'member')}` : 'Select people'), onDone, footerExtra = null }) {
  const s = app.store.get();
  const contacts = Object.values(s.users)
    .filter((u) => u.id !== s.meId && !exclude.includes(u.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selected = new Set();
  let query = '';

  const chips = h('div', { class: 'chips', 'aria-live': 'polite' });
  const list = h('ul', { class: 'contact-list', role: 'list' });
  const confirmBtn = button(confirm(0), { variant: 'primary', className: 'btn--block', disabled: true });
  const search = h('input', {
    class: 'search-field__input',
    type: 'search',
    placeholder: 'Search contacts',
    'aria-label': 'Search contacts',
    autocomplete: 'off',
    oninput: (e) => {
      query = normalize(e.target.value);
      filterList();
    },
  });

  // Rows are built once and updated in place, so a tap or Space keeps focus on the row.
  const rows = new Map(); // user id → { li, btn }
  for (const u of contacts) {
    const btn = h(
      'button',
      { type: 'button', class: 'contact ripple', role: 'checkbox', 'aria-checked': 'false', onclick: () => toggleUser(u.id) },
      h('span', { class: 'contact__avatar' }, avatar(u, 42), h('span', { class: 'contact__check', 'aria-hidden': 'true' }, icon('check', 14))),
      h('span', { class: 'contact__text' }, h('span', { class: 'contact__name' }, u.name), h('span', { class: cx('contact__status', u.status === 'online' && 'is-online') }, u.status === 'online' ? 'online' : 'last seen recently')),
    );
    rows.set(u.id, { li: h('li', null, btn), btn });
  }
  const empty = h('li', { class: 'contact-list__empty', hidden: true }, contacts.length ? 'No contacts match your search.' : 'Everyone in your contacts is already here.');
  list.append(...[...rows.values()].map((r) => r.li), empty);

  function renderChips() {
    chips.replaceChildren(
      ...[...selected].map((id) => {
        const u = s.users[id];
        return h(
          'button',
          {
            type: 'button',
            class: 'chip chip--person ripple',
            'aria-label': `Remove ${u.name}`,
            onclick: () => {
              toggleUser(id);
              search.focus({ preventScroll: true });
            },
          },
          avatar(u, 24),
          h('span', null, firstName(u.name)),
          icon('close', 14),
        );
      }),
    );
    confirmBtn.disabled = selected.size === 0;
    confirmBtn.querySelector('.btn__label').textContent = confirm(selected.size);
  }

  function toggleUser(id) {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    const row = rows.get(id);
    row.btn.classList.toggle('is-selected', selected.has(id));
    row.btn.setAttribute('aria-checked', String(selected.has(id)));
    renderChips();
  }

  function filterList() {
    let shown = 0;
    for (const u of contacts) {
      const match = !query || normalize(u.name).includes(query) || normalize(u.username).includes(query);
      rows.get(u.id).li.hidden = !match;
      if (match) shown += 1;
    }
    empty.hidden = shown > 0;
  }

  renderChips();
  filterList();

  return openSheet({
    title,
    subtitle,
    className: 'sheet--tall',
    body: h('div', { class: 'picker' }, h('label', { class: 'search-field' }, icon('search', 20), search), chips, list),
    footer: (sheet) => {
      confirmBtn.onclick = () => {
        const ids = [...selected];
        sheet.close('done');
        onDone?.(ids);
      };
      return h('div', { class: 'sheet-footer-stack' }, footerExtra, confirmBtn);
    },
  });
}

export function openAddMembers(app, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  if (!p) return;
  const permission = h(
    'div',
    { class: 'inline-setting' },
    h('span', { class: 'inline-setting__text' }, h('span', { class: 'inline-setting__title' }, 'Members can add and reorder songs'), h('span', { class: 'inline-setting__sub' }, 'Turn off to keep editing to yourself')),
    toggle({ checked: p.membersCanEdit, label: 'Members can add and reorder songs', onChange: (v) => app.actions.setMembersCanEdit(pid, v) }),
  );
  openContactPicker(app, {
    title: 'Add members',
    subtitle: p.groupId ? `They’ll also join the group chat.` : `Invite people to ${p.title}.`,
    exclude: p.memberIds,
    footerExtra: p.ownerId === s.meId ? permission : null,
    onDone: (ids) => {
      const added = app.actions.addMembers(pid, ids);
      if (!added.length) return;
      const names = added.map((id) => firstName(app.store.get().users[id].name));
      toast({
        leading: avatar(app.store.get().users[added[0]], 30),
        title: added.length === 1 ? `${names[0]} joined ${p.title}` : `${joinNames(names)} joined`,
        text: 'They can add songs and listen together with you.',
      });
    },
  });
}

export function openMembers(app, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  if (!p) return;
  const live = new Set(app.collab.liveListeners(pid));
  if (app.collab.inSession(pid) && app.player.playing) live.add(s.meId);
  openSheet({
    title: 'Members',
    subtitle: `${plural(p.memberIds.length, 'member')}, ${live.size} listening now`,
    className: 'sheet--tall',
    body: (sheet) =>
      h(
        'div',
        { class: 'sheet-list' },
        cell({
          leading: tintIcon('personAdd', '#3A95E8', 42),
          title: 'Add members',
          className: 'cell--accent',
          onClick: () => {
            sheet.close('pick');
            openAddMembers(app, pid);
          },
        }),
        ...p.memberIds.map((id) => {
          const u = s.users[id];
          const role = id === p.ownerId ? 'Owner' : p.membersCanEdit ? 'Can add songs' : 'Listener';
          return cell({
            leading: avatar(u, 42),
            title: id === s.meId ? `${u.name} (you)` : u.name,
            subtitle: live.has(id) ? 'Listening now' : u.status === 'online' ? 'online' : 'last seen recently',
            end: h('span', { class: 'cell__meta' }, role),
            className: live.has(id) ? 'cell--live' : '',
          });
        }),
      ),
  });
}

// ------------------------------------------------------------------ Menus

export function openTrackMenu(app, anchor, { trackId, playlistId = null, itemId = null }) {
  const s = app.store.get();
  const track = s.tracks[trackId];
  if (!track) return;
  const canEdit = playlistId ? sel.canEdit(s, playlistId) : false;
  const source = track.source?.kind === 'chat' ? s.chats[track.source.chatId] : null;
  const items = [
    { icon: 'plus', label: 'Add to playlist', onClick: () => openAddToPlaylist(app, [trackId]) },
    { icon: 'person', label: 'Go to artist', onClick: () => app.router.push('artist', { id: track.artistId }) },
    track.albumId && { icon: 'album', label: 'Go to album', onClick: () => app.router.push('album', { id: track.albumId }) },
    source && { icon: source.kind === 'saved' ? 'bookmark' : 'chat', label: `Show in ${source.title}`, onClick: () => app.router.push('track-picker', { source: track.source.chatId, focus: track.source.msgId, view: true }) },
    track.source?.kind === 'device' && { icon: 'phone', label: 'Uploaded from your phone', disabled: true },
    { icon: 'share', label: 'Share', onClick: () => toast({ iconName: 'link', text: 'Link to the original message copied.' }) },
    '-',
    playlistId && itemId && canEdit
      ? {
          icon: 'trash',
          label: 'Remove from playlist',
          danger: true,
          onClick: () => {
            const removed = app.actions.removeFromPlaylist(playlistId, itemId);
            toast({ iconName: 'trash', text: `Removed «${track.title}»`, action: { label: 'Undo', onClick: () => app.actions.restorePlaylistItem(playlistId, removed) } });
          },
        }
      : null,
    !playlistId
      ? {
          icon: 'trash',
          label: 'Remove from Music',
          danger: true,
          onClick: () => {
            const index = app.actions.removeFromLibrary(trackId);
            toast({ iconName: 'trash', text: `Removed «${track.title}» from Music`, action: { label: 'Undo', onClick: () => app.actions.restoreToLibrary(trackId, index) } });
          },
        }
      : null,
  ].filter(Boolean);
  if (items[items.length - 1] === '-') items.pop();
  openMenu(anchor, items, { label: `${track.title} options` });
}

export function openAddToPlaylist(app, trackIds) {
  const s = app.store.get();
  const lists = sel.playlists(s).filter((p) => sel.canEdit(s, p.id));
  openSheet({
    title: 'Add to playlist',
    className: 'sheet--tall',
    body: (sheet) =>
      h(
        'div',
        { class: 'sheet-list' },
        cell({
          leading: tintIcon('plus', '#3A95E8', 46),
          title: 'New playlist',
          className: 'cell--accent',
          onClick: () => {
            sheet.close('pick');
            app.router.push('create-playlist', { trackIds });
          },
        }),
        ...lists.map((p) =>
          cell({
            leading: cover(sel.playlistArt(p), 46, { radius: 12 }),
            title: p.title,
            subtitle: playlistMeta(app.store.get(), p),
            onClick: () => {
              sheet.close('pick');
              const added = app.actions.addToPlaylist(p.id, trackIds);
              toast({ iconName: added ? 'check' : 'info', text: added ? `Added to ${p.title}` : `Already in ${p.title}` });
            },
          }),
        ),
      ),
  });
}

export function playlistMeta(s, p) {
  const songs = plural(p.items.length, 'song');
  const shared = p.memberIds.length > 1;
  return shared ? `${songs}, ${plural(p.memberIds.length, 'member')}` : `${songs}, only you`;
}

export function openListenMode(app, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  if (!p) return;
  const together = p.listenMode === 'together';
  const live = app.collab.liveListeners(pid).map((id) => s.users[id]);
  const option = (mode, iconName, title, text, sheet) =>
    h(
      'button',
      {
        type: 'button',
        class: cx('mode-option ripple', (mode === 'together') === together && 'is-selected'),
        role: 'radio',
        'aria-checked': String((mode === 'together') === together),
        onclick: () => {
          sheet.close('pick');
          if (mode === 'together') joinTogether(app, pid);
          else leaveTogether(app, pid);
        },
      },
      h('span', { class: 'mode-option__icon', 'aria-hidden': 'true' }, icon(iconName, 24)),
      h('span', { class: 'mode-option__text' }, h('span', { class: 'mode-option__title' }, title), h('span', { class: 'mode-option__sub' }, text)),
      h('span', { class: 'mode-option__radio', 'aria-hidden': 'true' }),
    );
  openSheet({
    title: 'How do you want to listen?',
    body: (sheet) =>
      h(
        'div',
        { class: 'mode-sheet' },
        live.length
          ? h('div', { class: 'live-line' }, h('span', { class: 'avatar-stack' }, live.slice(0, 3).map((u) => avatar(u, 24))), h('span', null, `${joinNames(live.map((u) => firstName(u.name)))} ${live.length === 1 ? 'is' : 'are'} listening now`))
          : null,
        h(
          'div',
          { role: 'radiogroup', 'aria-label': 'Listening mode', class: 'mode-options' },
          option('together', 'headphones', 'Listen together', 'Play, pause and skips stay in sync for everyone listening.', sheet),
          option('solo', 'person', 'Listen on my own', 'Play at your own pace. Others won’t follow your playback.', sheet),
        ),
      ),
  });
}

export async function joinTogether(app, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  const pos = await app.collab.join(pid);
  const live = app.collab.liveListeners(pid).map((id) => firstName(s.users[id]?.name));
  if (pos && live.length) {
    const track = s.tracks[p.items.find((i) => i.id === pos.key)?.trackId];
    toast({ iconName: 'headphones', title: 'You’re listening together', text: `Synced with ${joinNames(live)} on «${track?.title}».` });
  } else {
    toast({ iconName: 'headphones', title: 'Listening together', text: 'Everyone who joins will hear what you hear.' });
  }
}

export function leaveTogether(app, pid) {
  app.collab.leave(pid);
  toast({ iconName: 'person', title: 'Listening on your own', text: 'Others won’t follow your playback. Rejoin any time.' });
}

export function openPlaylistMenu(app, anchor, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  if (!p) return;
  const shared = p.memberIds.length > 1;
  const owner = p.ownerId === s.meId;
  const items = [
    shared && (p.listenMode === 'together'
      ? { icon: 'person', label: 'Listen on my own', onClick: () => leaveTogether(app, pid) }
      : { icon: 'headphones', label: 'Listen together', onClick: () => joinTogether(app, pid) }),
    { icon: 'personAdd', label: 'Add members', onClick: () => openAddMembers(app, pid) },
    shared && { icon: 'group', label: `Members (${p.memberIds.length})`, onClick: () => openMembers(app, pid) },
    shared && !p.groupId && { icon: 'chat', label: 'Create or link a group chat', onClick: () => openLinkGroup(app, pid) },
    p.groupId && { icon: 'chat', label: 'Open group chat', onClick: () => app.openGroupChat(pid) },
    p.groupId && owner && {
      icon: 'link',
      label: 'Unlink group chat',
      onClick: () => {
        app.actions.unlinkGroup(pid);
        toast({ iconName: 'link', text: 'Group chat unlinked. The chat itself stays.', action: { label: 'Undo', onClick: () => app.actions.linkGroup(pid, p.groupId) } });
      },
    },
    { icon: 'edit', label: 'Edit name and cover', onClick: () => openRename(app, pid) },
    { icon: 'share', label: 'Share playlist', onClick: () => toast({ iconName: 'link', text: 'Invite link copied. Anyone with it can ask to join.' }) },
    '-',
    owner
      ? {
          icon: 'trash',
          label: 'Delete playlist',
          danger: true,
          onClick: () => {
            app.router.pop();
            const snapshot = app.actions.deletePlaylist(pid);
            if (app.player.isPlayingContext({ type: 'playlist', id: pid })) app.player.stop();
            toast({ iconName: 'trash', text: `Deleted «${p.title}»`, action: { label: 'Undo', onClick: () => app.actions.restorePlaylist(snapshot) } });
          },
        }
      : { icon: 'logout', label: 'Leave playlist', danger: true, onClick: () => toast({ iconName: 'info', text: 'Leaving is available to members in the full app.' }) },
  ].filter(Boolean);
  openMenu(anchor, items, { label: `${p.title} options` });
}

export function openLinkGroup(app, pid) {
  const s = app.store.get();
  const p = s.playlists[pid];
  const groups = Object.values(s.chats).filter((c) => c.kind === 'group' && !c.playlistId);
  const members = p.memberIds.map((id) => s.users[id]).filter(Boolean);
  openSheet({
    title: 'Group chat',
    subtitle: 'Optional. Members can talk about the music without leaving the player.',
    body: (sheet) =>
      h(
        'div',
        { class: 'sheet-list' },
        cell({
          leading: avatar(null, 46, { art: sel.playlistArt(p) }),
          title: `Create «${p.title}»`,
          subtitle: `New group with ${plural(members.length, 'member')}`,
          onClick: () => {
            sheet.close('pick');
            app.actions.createGroupFor(pid);
            toast({ iconName: 'chat', title: 'Group chat created', text: `Everyone in ${p.title} was added.`, action: { label: 'Open', onClick: () => app.openGroupChat(pid) } });
          },
        }),
        groups.length ? h('p', { class: 'sheet-caption' }, 'Or link a group you’re already in') : null,
        ...groups.map((g) =>
          cell({
            leading: avatar(g, 46),
            title: g.title,
            subtitle: g.members ? `${g.members} members` : `${plural(g.memberIds?.length || 0, 'member')}`,
            onClick: () => {
              sheet.close('pick');
              app.actions.linkGroup(pid, g.id);
              toast({ iconName: 'link', text: `Linked ${g.title} to ${p.title}.`, action: { label: 'Open', onClick: () => app.openGroupChat(pid) } });
            },
          }),
        ),
      ),
  });
}

export function openRename(app, pid) {
  const p = app.store.get().playlists[pid];
  if (!p) return;
  let emoji = p.emoji;
  const input = h('input', { class: 'text-field__input', value: p.title, maxlength: '64', 'aria-label': 'Playlist name', autofocus: true, autocomplete: 'off' });
  const preview = h('span', { class: 'rename-preview' });
  const paint = () => preview.replaceChildren(cover({ ...sel.playlistArt(p), emoji }, 64, { radius: 16 }));
  paint();
  const emojiRow = h(
    'div',
    { class: 'emoji-row', role: 'radiogroup', 'aria-label': 'Cover emoji' },
    PLAYLIST_EMOJI.map((e) =>
      h('button', {
        type: 'button',
        class: cx('emoji-pick', e === emoji && 'is-selected'),
        role: 'radio',
        'aria-checked': String(e === emoji),
        'aria-label': `Cover ${e}`,
        onclick: (ev) => {
          emoji = e;
          emojiRow.querySelectorAll('.emoji-pick').forEach((b) => {
            const on = b === ev.currentTarget;
            b.classList.toggle('is-selected', on);
            b.setAttribute('aria-checked', String(on));
          });
          paint();
        },
      }, e),
    ),
  );
  openSheet({
    title: 'Edit playlist',
    body: h('div', { class: 'rename' }, h('div', { class: 'rename__head' }, preview, h('label', { class: 'text-field' }, h('span', { class: 'text-field__label' }, 'Name'), input)), emojiRow),
    footer: (sheet) =>
      button('Save', {
        className: 'btn--block',
        onClick: () => {
          if (!input.value.trim()) {
            input.focus();
            return;
          }
          app.actions.renamePlaylist(pid, input.value);
          app.actions.setPlaylistLook(pid, { emoji });
          sheet.close('done');
          toast({ iconName: 'check', text: 'Playlist saved' });
        },
      }),
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.target.closest('.sheet')?.querySelector('.sheet__footer .btn')?.click();
  });
}

export function noResults(text) {
  return emptyState({ iconName: 'search', title: 'No results', text });
}
