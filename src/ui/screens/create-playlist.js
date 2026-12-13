// New playlist: name and cover, then optionally members (collaborative) and
// an optional linked group chat. Solo is the default; sharing is one step.

import { h, cx } from '../../core/dom.js';
import { icon } from '../icons.js';
import { cover, appBar, button, cell, toggle, avatar } from '../components/common.js';
import { toast } from '../components/toast.js';
import { openContactPicker } from '../flows.js';
import { PLAYLIST_EMOJI, PLAYLIST_HUES } from '../../domain/constants.js';
import { plural, firstName, joinNames } from '../../core/format.js';

export function createPlaylistScreen(app, { trackIds = [] } = {}) {
  const { store, actions } = app;
  let emoji = PLAYLIST_EMOJI[0];
  let hue = PLAYLIST_HUES[0];
  let members = [];
  let createGroup = false;
  let membersCanEdit = true;

  const hues = () => [hue, (hue + 44) % 360];
  const preview = h('span', { class: 'create__cover' });
  const paint = () => preview.replaceChildren(cover({ style: 'emoji', seed: `new:${hue}:${emoji}`, hues: hues(), emoji }, 120, { radius: 28 }));

  const nameInput = h('input', {
    class: 'text-field__input',
    id: 'new-playlist-name',
    placeholder: 'Playlist name',
    maxlength: '64',
    autocomplete: 'off',
    oninput: () => update(),
    onkeydown: (e) => {
      if (e.key === 'Enter' && !createBtn.disabled) createBtn.click();
    },
  });

  const emojiRow = h(
    'div',
    { class: 'emoji-row', role: 'radiogroup', 'aria-label': 'Cover emoji' },
    PLAYLIST_EMOJI.map((e) =>
      h(
        'button',
        {
          type: 'button',
          class: cx('emoji-pick', e === emoji && 'is-selected'),
          role: 'radio',
          'aria-checked': String(e === emoji),
          'aria-label': `Cover ${e}`,
          onclick: () => {
            emoji = e;
            mark(emojiRow, '.emoji-pick', (b) => b.textContent === e);
            paint();
          },
        },
        e,
      ),
    ),
  );

  const hueRow = h(
    'div',
    { class: 'hue-row', role: 'radiogroup', 'aria-label': 'Cover colour' },
    PLAYLIST_HUES.map((x) =>
      h('button', {
        type: 'button',
        class: cx('hue-pick', x === hue && 'is-selected'),
        role: 'radio',
        'aria-checked': String(x === hue),
        'aria-label': `Colour ${PLAYLIST_HUES.indexOf(x) + 1}`,
        dataset: { hue: String(x) },
        style: { '--h1': `hsl(${x} 82% 62%)`, '--h2': `hsl(${(x + 44) % 360} 74% 48%)` },
        onclick: () => {
          hue = x;
          mark(hueRow, '.hue-pick', (b) => Number(b.dataset.hue) === x);
          paint();
        },
      }),
    ),
  );

  function mark(row, selector, isOn) {
    row.querySelectorAll(selector).forEach((b) => {
      const on = isOn(b);
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-checked', String(on));
    });
  }

  const membersBox = h('div', { class: 'create__members' });
  const createBtn = button('Create playlist', { className: 'btn--block', disabled: true, onClick: create });

  function renderMembers() {
    const s = store.get();
    const users = members.map((id) => s.users[id]).filter(Boolean);
    membersBox.replaceChildren(
      h(
        'ul',
        { class: 'list-card' },
        h(
          'li',
          null,
          cell({
            leading: h('span', { class: 'new-tile new-tile--round', 'aria-hidden': 'true' }, icon('personAdd', 22)),
            title: users.length ? 'Edit members' : 'Add members',
            subtitle: users.length ? joinNames(users.map((u) => firstName(u.name)), 4) : 'Optional. Friends can add songs and listen with you.',
            className: 'cell--accent',
            onClick: pickMembers,
          }),
        ),
        users.length
          ? [
              h(
                'li',
                { class: 'create__chips' },
                users.map((u) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'chip chip--person ripple',
                      'aria-label': `Remove ${u.name}`,
                      onclick: () => {
                        members = members.filter((id) => id !== u.id);
                        if (!members.length) createGroup = false;
                        renderMembers();
                      },
                    },
                    avatar(u, 24),
                    h('span', null, firstName(u.name)),
                    icon('close', 14),
                  ),
                ),
              ),
              h(
                'li',
                null,
                cell({
                  leading: h('span', { class: 'tint-icon', style: { '--tint': '#3A95E8', '--size': '36px' }, 'aria-hidden': 'true' }, icon('chat', 20)),
                  title: 'Create a group chat',
                  subtitle: 'Optional. Talk about the music without leaving the player.',
                  end: toggle({ checked: createGroup, label: 'Create a group chat', onChange: (v) => (createGroup = v) }),
                }),
              ),
              h(
                'li',
                null,
                cell({
                  leading: h('span', { class: 'tint-icon', style: { '--tint': '#8C6CF2', '--size': '36px' }, 'aria-hidden': 'true' }, icon('drag', 20)),
                  title: 'Members can add and reorder songs',
                  subtitle: 'Turn off to keep editing to yourself.',
                  end: toggle({ checked: membersCanEdit, label: 'Members can add and reorder songs', onChange: (v) => (membersCanEdit = v) }),
                }),
              ),
            ]
          : null,
      ),
    );
  }

  function pickMembers() {
    openContactPicker(app, {
      title: 'Add members',
      subtitle: 'They’ll be able to add songs and listen together.',
      exclude: [],
      confirm: (n) => (n ? `Choose ${plural(n, 'person', 'people')}` : 'Select people'),
      onDone: (ids) => {
        members = [...new Set([...members, ...ids])];
        renderMembers();
      },
    });
  }

  function update() {
    createBtn.disabled = !nameInput.value.trim();
  }

  function create() {
    const title = nameInput.value.trim();
    if (!title) {
      nameInput.focus();
      return;
    }
    const id = actions.createPlaylist({ title, emoji, hues: hues(), memberIds: members, createGroup: createGroup && members.length > 0, membersCanEdit });
    if (trackIds.length) actions.addToPlaylist(id, trackIds);
    app.router.replace('player', { context: { type: 'playlist', id } });
    toast({
      iconName: 'check',
      title: 'Playlist created',
      text: members.length ? `${title} is shared with ${plural(members.length, 'person', 'people')}.` : trackIds.length ? `${plural(trackIds.length, 'song')} added.` : 'Add songs to get it started.',
    });
  }

  paint();
  renderMembers();
  update();

  const el = h(
    'section',
    { class: 'create' },
    appBar({ title: 'New playlist', onBack: () => app.router.pop() }),
    h(
      'div',
      { class: 'screen__scroll' },
      h(
        'div',
        { class: 'page__inner create__inner' },
        h('div', { class: 'create__head' }, preview),
        h('label', { class: 'text-field', for: 'new-playlist-name' }, h('span', { class: 'text-field__label' }, 'Name'), nameInput),
        h('p', { class: 'create__label', id: 'cover-label' }, 'Cover'),
        emojiRow,
        hueRow,
        h('p', { class: 'create__label' }, 'Sharing'),
        membersBox,
      ),
    ),
    h('div', { class: 'picker-footer' }, createBtn),
  );

  return {
    el,
    chrome: { nav: false, mini: false },
    onShow() {
      setTimeout(() => nameInput.focus({ preventScroll: true }), 340);
    },
  };
}
