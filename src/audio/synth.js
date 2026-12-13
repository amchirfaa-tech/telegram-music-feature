// Procedural song generator for the prototype's mock catalogue.
//
// Pure sequencing (no Web Audio here): a seeded "song plan" describes tempo,
// key, chord progression and arrangement; eventsForStep() returns the notes to
// play on each 16th-note step. The engine schedules them with Web Audio. This
// keeps every demo track playable, seekable and royalty-free.

import { mulberry32, hashString, hash32, pick } from '../core/random.js';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

// Scale-degree progressions (0-based degrees).
const MAJOR_PROGRESSIONS = [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 0, 4, 5], [1, 4, 0, 5], [0, 3, 5, 4]];
const MINOR_PROGRESSIONS = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 4, 5, 3], [5, 6, 0, 0], [0, 2, 3, 5]];

export const GENRES = {
  lofi: { label: 'Lo-fi', bpm: [74, 88], bars: [52, 64], swing: 0.14, drums: 'boom', bass: 'sine', chords: 'keys', lead: 'pluck', sevenths: true, chordBars: 1 },
  pop: { label: 'Pop', bpm: [96, 112], bars: [68, 80], swing: 0, drums: 'pop', bass: 'pop', chords: 'pad', lead: 'pluck', sevenths: false, chordBars: 1 },
  synthwave: { label: 'Synthwave', bpm: [86, 100], bars: [64, 76], swing: 0, drums: 'synth', bass: 'pulse', chords: 'pad', lead: 'arp', sevenths: false, chordBars: 2, modes: ['minor'] },
  house: { label: 'House', bpm: [118, 124], bars: [88, 100], swing: 0, drums: 'four', bass: 'offbeat', chords: 'stab', lead: 'arp', sevenths: true, chordBars: 2 },
  afro: { label: 'Afrobeats', bpm: [100, 110], bars: [76, 88], swing: 0.06, drums: 'afro', bass: 'sync', chords: 'pad', lead: 'guitar', sevenths: false, chordBars: 1 },
  ambient: { label: 'Ambient', bpm: [68, 80], bars: [44, 52], swing: 0, drums: 'none', bass: 'sub', chords: 'pad', lead: 'bell', sevenths: true, chordBars: 2 },
};

const ENERGY = { intro: 0.55, verse: 0.8, chorus: 1, break: 0.62, outro: 0.6 };

const planCache = new Map();

export function songPlan(spec) {
  const cacheKey = JSON.stringify(spec);
  if (planCache.has(cacheKey)) return planCache.get(cacheKey);
  const genre = GENRES[spec.genre] ? spec.genre : 'pop';
  const g = GENRES[genre];
  const seedInt = hashString(String(spec.seed ?? genre));
  const rnd = mulberry32(seedInt);
  const bpm = spec.bpm ?? Math.round(g.bpm[0] + rnd() * (g.bpm[1] - g.bpm[0]));
  const bars = spec.bars ?? Math.max(16, Math.round((g.bars[0] + rnd() * (g.bars[1] - g.bars[0])) / 4) * 4);
  const mode = spec.mode ?? (g.modes ? pick(rnd, g.modes) : rnd() < 0.5 ? 'major' : 'minor');
  const root = spec.root ?? 45 + Math.floor(rnd() * 10);
  const progression = spec.progression ?? pick(rnd, mode === 'major' ? MAJOR_PROGRESSIONS : MINOR_PROGRESSIONS);
  const stepDur = 60 / bpm / 4;
  const plan = {
    genre,
    g,
    bpm,
    bars,
    mode,
    root,
    progression,
    scale: mode === 'major' ? MAJOR : MINOR,
    stepDur,
    totalSteps: bars * 16,
    duration: bars * 16 * stepDur,
    leadMask: makeMask(rnd, g.lead),
    motif: Array.from({ length: 32 }, () => Math.floor(rnd() * 4)),
    arpShape: pick(rnd, ['up', 'down', 'updown', 'pinky']),
    seedInt,
    sections: buildSections(bars),
  };
  planCache.set(cacheKey, plan);
  return plan;
}

export function songDuration(spec) {
  return songPlan(spec).duration;
}

function makeMask(rnd, lead) {
  const density = lead === 'pluck' ? 0.3 : lead === 'guitar' ? 0.4 : lead === 'bell' ? 0.14 : 1;
  const mask = [];
  for (let i = 0; i < 32; i++) {
    const strong = i % 4 === 0 ? 0.25 : i % 2 === 0 ? 0.1 : 0;
    mask.push(rnd() < density + strong ? 1 : 0);
  }
  mask[0] = 1;
  return mask;
}

export function buildSections(bars) {
  const mid = Math.max(16, bars - 8);
  const verse = Math.max(4, Math.round((mid * 0.28) / 4) * 4);
  const chorus = Math.max(4, Math.round((mid * 0.3) / 4) * 4);
  const brk = Math.max(4, Math.round((mid * 0.12) / 4) * 4);
  const chorus2 = Math.max(4, mid - verse - chorus - brk);
  const parts = [['intro', 4], ['verse', verse], ['chorus', chorus], ['break', brk], ['chorus', chorus2], ['outro', 4]];
  let start = 0;
  const sections = parts.map(([name, len]) => {
    const s = { name, start, end: start + len };
    start += len;
    return s;
  });
  sections[sections.length - 1].end = Math.max(bars, sections[sections.length - 1].start + 1);
  return sections;
}

export function sectionAt(plan, bar) {
  for (const s of plan.sections) if (bar >= s.start && bar < s.end) return s;
  return plan.sections[plan.sections.length - 1];
}

export function chordDegreeAt(plan, bar) {
  const idx = Math.floor(bar / plan.g.chordBars) % plan.progression.length;
  return plan.progression[idx];
}

function scaleNote(plan, idx) {
  const octave = Math.floor(idx / 7);
  const degree = ((idx % 7) + 7) % 7;
  return plan.root + plan.scale[degree] + 12 * octave;
}

export function chordNotes(plan, degree) {
  const count = plan.g.sevenths ? 4 : 3;
  return [0, 2, 4, 6]
    .slice(0, count)
    .map((i) => {
      let m = scaleNote(plan, degree + i) + 12;
      while (m < 55) m += 12;
      while (m > 74) m -= 12;
      return m;
    })
    .sort((a, b) => a - b);
}

function bassNote(plan, degree) {
  let m = scaleNote(plan, degree);
  while (m > 55) m -= 12;
  while (m < 38) m += 12;
  return m;
}

/** All note events that start on 16th-note `step`. */
export function eventsForStep(plan, step) {
  const events = [];
  if (step < 0 || step >= plan.totalSteps) return events;
  const g = plan.g;
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const s32 = step % 32;
  const section = sectionAt(plan, bar);
  const name = section.name;
  const barInSection = bar - section.start;
  const sectionLength = section.end - section.start;
  const lastBar = bar === section.end - 1;
  const degree = chordDegreeAt(plan, bar);
  const chord = chordNotes(plan, degree);
  const bass = bassNote(plan, degree);
  const rnd = hash32(plan.seedInt ^ Math.imul(step + 1, 2654435761));

  let energy = ENERGY[name];
  if (name === 'intro') energy *= 0.6 + 0.4 * (barInSection / Math.max(1, sectionLength));
  if (name === 'outro') energy *= 1 - (barInSection / Math.max(1, sectionLength)) * 0.75;
  const v = (x) => Math.min(1, x * energy * (0.9 + rnd * 0.2));

  // Drums
  if (g.drums !== 'none') {
    if (name === 'verse' || name === 'chorus') addDrums(events, g.drums, s, name === 'chorus', v, rnd, lastBar);
    else if (name === 'intro' && s % 4 === 2) events.push({ inst: 'hat', vel: v(0.3) });
    if (name === 'chorus' && barInSection === 0 && s === 0) events.push({ inst: 'crash', vel: v(0.55) });
  } else if (name === 'chorus' && s === 0) {
    events.push({ inst: 'kick', vel: 0.3 });
  }
  if (name === 'break' && lastBar && s === 0) events.push({ inst: 'riser', vel: 0.6, dur: 16 });

  // Bass
  const bassOn = name === 'verse' || name === 'chorus' || (name === 'break' && g.bass === 'sub');
  if (bassOn) addBass(events, g.bass, s, bass, v);

  // Chords and lead
  addChords(events, plan, s, bar, chord, v, name);
  addLead(events, plan, s, s32, chord, v, name);
  return events;
}

function addDrums(events, kind, s, chorus, v, rnd, fill) {
  switch (kind) {
    case 'boom':
      if (s === 0 || s === 10 || (s === 7 && rnd < 0.35)) events.push({ inst: 'kick', vel: v(s === 0 ? 0.9 : 0.7) });
      if (s === 4 || s === 12) events.push({ inst: 'snare', vel: v(0.5), soft: true });
      if (s % 2 === 0) events.push({ inst: 'hat', vel: v(s % 4 === 0 ? 0.28 : 0.18) });
      break;
    case 'pop':
      if (s === 0 || s === 8 || (s === 10 && chorus) || (s === 6 && rnd < 0.25)) events.push({ inst: 'kick', vel: v(0.9) });
      if (s === 4 || s === 12) events.push({ inst: 'snare', vel: v(0.65) });
      if (s % 2 === 0) events.push({ inst: 'hat', vel: v(s % 4 === 0 ? 0.3 : 0.2) });
      if (chorus && s === 14) events.push({ inst: 'openhat', vel: v(0.24) });
      break;
    case 'synth':
      if (s === 0 || s === 8) events.push({ inst: 'kick', vel: v(0.95) });
      if (s === 4 || s === 12) events.push({ inst: 'snare', vel: v(0.7), big: true });
      if (s % 2 === 0) events.push({ inst: 'hat', vel: v(chorus ? 0.22 : 0.15) });
      break;
    case 'four':
      if (s % 4 === 0) events.push({ inst: 'kick', vel: v(0.95) });
      if (s === 4 || s === 12) events.push({ inst: 'clap', vel: v(0.55) });
      if (s % 4 === 2) events.push({ inst: chorus ? 'openhat' : 'hat', vel: v(chorus ? 0.22 : 0.3) });
      if (chorus) events.push({ inst: 'shaker', vel: v(s % 2 ? 0.22 : 0.36) });
      break;
    case 'afro':
      if (s === 0 || s === 7 || s === 10) events.push({ inst: 'kick', vel: v(s === 0 ? 0.9 : 0.72) });
      if (s === 4 || s === 12) events.push({ inst: 'rim', vel: v(0.5) });
      if (s === 3 || s === 11) events.push({ inst: 'conga', note: 1, vel: v(0.55) });
      if (s === 6 || s === 14) events.push({ inst: 'conga', note: 0, vel: v(0.5) });
      events.push({ inst: 'shaker', vel: v(s % 4 === 0 ? 0.42 : s % 2 === 0 ? 0.28 : 0.18) });
      break;
    default:
      break;
  }
  if (fill && kind !== 'boom' && s >= 12) events.push({ inst: 'snare', vel: v(0.25 + (s - 12) * 0.1) });
}

function addBass(events, kind, s, note, v) {
  switch (kind) {
    case 'sine':
      if (s === 0) events.push({ inst: 'bass', note, dur: 6, vel: v(0.85), wave: 'sine' });
      if (s === 10) events.push({ inst: 'bass', note, dur: 4, vel: v(0.7), wave: 'sine' });
      if (s === 14) events.push({ inst: 'bass', note: note + 7, dur: 2, vel: v(0.5), wave: 'sine' });
      break;
    case 'pop':
      if (s % 2 === 0) events.push({ inst: 'bass', note, dur: 2, vel: v(s % 4 === 0 ? 0.8 : 0.58), wave: 'triangle' });
      break;
    case 'pulse':
      if (s % 2 === 0) events.push({ inst: 'bass', note: s % 4 === 2 ? note + 12 : note, dur: 2, vel: v(0.7), wave: 'sawtooth', filter: true });
      break;
    case 'offbeat':
      if (s % 4 === 2) events.push({ inst: 'bass', note, dur: 2, vel: v(0.85), wave: 'sawtooth', filter: true });
      if (s === 7 || s === 15) events.push({ inst: 'bass', note: note + 12, dur: 1, vel: v(0.45), wave: 'sawtooth', filter: true });
      break;
    case 'sync':
      if ([0, 3, 6, 10, 14].includes(s)) {
        const n = s === 6 ? note + 7 : s === 14 ? note + 12 : note;
        events.push({ inst: 'bass', note: n, dur: 2, vel: v(s === 0 ? 0.85 : 0.62), wave: 'triangle' });
      }
      break;
    case 'sub':
      if (s === 0) events.push({ inst: 'bass', note, dur: 16, vel: v(0.6), wave: 'sine', long: true });
      break;
    default:
      break;
  }
}

function addChords(events, plan, s, bar, chord, v, name) {
  const g = plan.g;
  const atChange = s === 0 && bar % g.chordBars === 0;
  switch (g.chords) {
    case 'pad':
      if (atChange) events.push({ inst: 'pad', notes: chord, dur: g.chordBars * 16, vel: v(name === 'chorus' ? 0.9 : 0.75), bright: plan.genre === 'synthwave' });
      break;
    case 'keys':
      if (s === 0) events.push({ inst: 'keys', notes: chord, dur: 14, vel: v(0.8) });
      if (s === 8 && name === 'chorus') events.push({ inst: 'keys', notes: chord.slice(1), dur: 6, vel: v(0.4) });
      break;
    case 'stab':
      if (name === 'break' || name === 'intro' || name === 'outro') {
        if (atChange) events.push({ inst: 'pad', notes: chord, dur: g.chordBars * 16, vel: v(0.7) });
      } else if (s === 3 || s === 6 || s === 11 || (s === 14 && name === 'chorus')) {
        events.push({ inst: 'stab', notes: chord, dur: 1, vel: v(0.75) });
      }
      break;
    default:
      break;
  }
}

function arpSequence(shape, tones) {
  const up = [...tones, tones[0] + 12];
  switch (shape) {
    case 'down':
      return up.slice().reverse();
    case 'updown':
      return [...up, ...up.slice(1, -1).reverse()];
    case 'pinky':
      return up.flatMap((n) => [n, up[up.length - 1]]).slice(0, 8);
    default:
      return up;
  }
}

function addLead(events, plan, s, s32, chord, v, name) {
  const tones = chord.map((n) => n + 12);
  switch (plan.g.lead) {
    case 'pluck':
      if (name === 'intro' || name === 'outro') {
        if (s % 8 === 0) events.push({ inst: 'pluck', note: tones[(s / 8 + (s32 >> 4)) % tones.length], dur: 4, vel: v(0.42) });
        return;
      }
      if (name === 'verse' && s32 >= 16) return;
      if (plan.leadMask[s32]) {
        const lift = plan.motif[(s32 + 7) % 32] === 3 ? 12 : 0;
        events.push({ inst: 'pluck', note: tones[plan.motif[s32] % tones.length] + lift, dur: 2, vel: v(0.58) });
      }
      break;
    case 'arp':
      if (name === 'chorus' || name === 'break') {
        const seq = arpSequence(plan.arpShape, tones);
        events.push({ inst: 'arp', note: seq[s % seq.length], dur: 1, vel: v(name === 'break' ? 0.45 : 0.6) });
      }
      break;
    case 'guitar':
      if (name !== 'intro' && name !== 'outro' && [2, 5, 8, 11, 13].includes(s)) {
        events.push({ inst: 'guitar', note: tones[(s + plan.motif[s32]) % tones.length], dur: 1, vel: v(0.55) });
      }
      break;
    case 'bell':
      if (s === 0 || (s === 8 && plan.leadMask[s32]) || (s === 12 && name === 'chorus')) {
        events.push({ inst: 'bell', note: tones[plan.motif[s32] % tones.length], dur: 8, vel: v(0.5) });
      }
      break;
    default:
      break;
  }
}

/** Notes that should already be sounding when playback starts mid-chord (after a seek). */
export function sustainedAt(plan, step) {
  const out = [];
  if (step <= 0 || step >= plan.totalSteps) return out;
  const g = plan.g;
  const bar = Math.floor(step / 16);
  const changeStep = (bar - (bar % g.chordBars)) * 16;
  const elapsed = step - changeStep;
  if (elapsed <= 0) return out;
  const section = sectionAt(plan, bar).name;
  const padNow = g.chords === 'pad' || (g.chords === 'stab' && (section === 'break' || section === 'intro' || section === 'outro'));
  const remaining = g.chordBars * 16 - elapsed;
  if (padNow && remaining > 2) {
    out.push({ inst: 'pad', notes: chordNotes(plan, chordDegreeAt(plan, bar)), dur: remaining, vel: 0.55, bright: plan.genre === 'synthwave' });
  }
  return out;
}
