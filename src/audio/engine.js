// AudioEngine: one AudioContext, a master chain with an analyser (drives the
// player's visualiser and the member bubbles' pulse) and two kinds of sources:
//   • SynthSource — procedural demo songs (see synth.js), lookahead-scheduled.
//   • MediaSource — real audio files imported from the device (<audio> element
//     routed through Web Audio so the visualiser works for them too).
//
// In Telegram's apps this layer maps to MediaController (Android) /
// MediaManager (iOS): the UI only talks to the play/pause/seek/position API.

import { Emitter } from '../core/emitter.js';
import { songPlan, eventsForStep, sustainedAt } from './synth.js';
import { createInstruments, impulseResponse } from './instruments.js';

class SynthSource {
  constructor(engine, plan) {
    this.engine = engine;
    this.plan = plan;
    this.bus = null;
    this.timer = 0;
    this.startTime = 0;
    this.step = 0;
    this.vinyl = null;
  }

  start(offset) {
    const engine = this.engine;
    const ctx = engine.ensureContext();
    this.stop();
    this.bus = engine.createBus();
    engine.setDelayTime(this.plan.stepDur * 3);
    const lead = 0.05;
    const at = ctx.currentTime + lead;
    this.startTime = at - offset;
    this.step = Math.ceil(offset / this.plan.stepDur - 1e-6);
    for (const ev of sustainedAt(this.plan, this.step)) engine.instruments.play(ev, at, this.bus, this.plan);
    if (this.plan.genre === 'lofi') this.vinyl = engine.instruments.vinyl(this.bus, at);
    this.pump();
    this.timer = setInterval(() => this.pump(), 25);
  }

  pump() {
    const ctx = this.engine.ctx;
    const plan = this.plan;
    if (!ctx || !this.bus) return;
    const horizon = ctx.currentTime + (document.hidden ? 1.2 : 0.2);
    while (this.step < plan.totalSteps) {
      const swing = this.step % 2 === 1 ? plan.g.swing * plan.stepDur : 0;
      const t = this.startTime + this.step * plan.stepDur + swing;
      if (t > horizon) break;
      if (t >= ctx.currentTime - 0.005) {
        for (const ev of eventsForStep(plan, this.step)) this.engine.instruments.play(ev, t, this.bus, plan);
      }
      this.step++;
    }
  }

  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    if (this.vinyl) {
      try {
        this.vinyl.stop();
      } catch {
        /* already stopped */
      }
      this.vinyl = null;
    }
    if (this.bus) {
      this.bus.release();
      this.bus = null;
    }
  }

  position() {
    const ctx = this.engine.ctx;
    return ctx ? ctx.currentTime - this.startTime : 0;
  }

  dispose() {
    this.stop();
  }
}

class MediaSource {
  constructor(engine, url) {
    this.engine = engine;
    this.el = new Audio();
    this.el.preload = 'auto';
    this.el.src = url;
    this.node = null;
    this.gain = null;
    this.pendingOffset = null;
    this.el.addEventListener('ended', () => engine.handleEnded());
    this.el.addEventListener('loadedmetadata', () => {
      if (this.pendingOffset != null) {
        this.el.currentTime = this.pendingOffset;
        this.pendingOffset = null;
      }
    });
  }

  start(offset) {
    const ctx = this.engine.ensureContext();
    if (!this.node) {
      this.node = ctx.createMediaElementSource(this.el);
      this.gain = ctx.createGain();
      this.node.connect(this.gain).connect(this.engine.input);
    }
    if (this.el.readyState >= 1) this.el.currentTime = offset;
    else this.pendingOffset = offset;
    const played = this.el.play();
    played?.catch?.((err) => this.engine.emit('error', err));
  }

  stop() {
    this.el.pause();
  }

  position() {
    return this.el.currentTime || 0;
  }

  dispose() {
    this.el.pause();
    this.node?.disconnect();
    this.gain?.disconnect();
    this.el.removeAttribute('src');
    this.el.load();
  }
}

export class AudioEngine extends Emitter {
  constructor({ resolveFileUrl } = {}) {
    super();
    this.ctx = null;
    this.source = null;
    this.track = null;
    this.offset = 0;
    this.playing = false;
    this.resolveFileUrl = resolveFileUrl;
    this.endedFired = false;
    this.watchTimer = 0;
    this.levelsCache = { level: 0, bass: 0, mid: 0, high: 0 };
    this.levelsAt = 0;
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'playback' });
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.input.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.output = ctx.createGain();
    this.output.gain.value = 0.9;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.78;
    this.input.connect(comp).connect(this.output).connect(this.analyser).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulseResponse(ctx, 2.4, 3.2);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.32;
    this.reverb.connect(reverbOut).connect(this.input);

    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = 0.375;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const feedbackFilter = ctx.createBiquadFilter();
    feedbackFilter.type = 'lowpass';
    feedbackFilter.frequency.value = 2600;
    this.delay.connect(feedbackFilter).connect(feedback).connect(this.delay);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.22;
    this.delay.connect(delayOut).connect(this.input);

    this.instruments = createInstruments(ctx);
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  createBus() {
    const ctx = this.ctx;
    const dry = ctx.createGain();
    const rev = ctx.createGain();
    const del = ctx.createGain();
    dry.connect(this.input);
    rev.connect(this.reverb);
    del.connect(this.delay);
    return {
      dry,
      rev,
      del,
      release() {
        const t = ctx.currentTime;
        for (const g of [dry, rev, del]) {
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(g.gain.value, t);
          g.gain.linearRampToValueAtTime(0, t + 0.06);
        }
        setTimeout(() => [dry, rev, del].forEach((g) => g.disconnect()), 500);
      },
    };
  }

  setDelayTime(seconds) {
    if (!this.ctx) return;
    this.delay.delayTime.setTargetAtTime(Math.min(1.5, seconds), this.ctx.currentTime, 0.05);
  }

  async load(track, { position = 0 } = {}) {
    this.stopSource();
    this.source?.dispose();
    this.source = null;
    this.track = track;
    this.playing = false;
    this.endedFired = false;
    this.offset = Math.max(0, Math.min(position, Math.max(0, (track.duration || 0) - 0.5)));
    if (track.synth) {
      this.source = new SynthSource(this, songPlan(track.synth));
    } else if (track.file) {
      const url = await this.resolveFileUrl?.(track);
      if (this.track !== track) return;
      if (!url) {
        this.emit('error', new Error('This song\'s file is no longer on this device.'));
        return;
      }
      this.source = new MediaSource(this, url);
    }
    this.emit('load', track);
  }

  play() {
    if (!this.source || this.playing) return;
    this.ensureContext();
    if (this.offset >= this.duration - 0.05) this.offset = 0;
    this.endedFired = false;
    this.source.start(this.offset);
    this.playing = true;
    this.watchEnd();
    this.emit('state', true);
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.position;
    this.stopSource();
    this.playing = false;
    this.emit('state', false);
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(seconds) {
    const target = Math.max(0, Math.min(seconds, Math.max(0, this.duration - 0.25)));
    if (this.playing && this.source) {
      this.source.stop();
      this.source.start(target);
    }
    this.offset = target;
    this.endedFired = false;
    this.emit('seek', target);
  }

  get position() {
    if (this.playing && this.source) return Math.max(0, Math.min(this.source.position(), this.duration));
    return this.offset;
  }

  get duration() {
    return this.track?.duration || 0;
  }

  stopSource() {
    clearInterval(this.watchTimer);
    this.watchTimer = 0;
    this.source?.stop();
  }

  watchEnd() {
    clearInterval(this.watchTimer);
    this.watchTimer = setInterval(() => {
      if (this.playing && this.duration && this.position >= this.duration - 0.05) this.handleEnded();
    }, 200);
  }

  handleEnded() {
    if (this.endedFired) return;
    this.endedFired = true;
    this.stopSource();
    this.playing = false;
    this.offset = 0;
    this.emit('state', false);
    this.emit('ended', this.track);
  }

  /** Smoothed loudness bands in [0, 1] for visuals. Cached per frame. */
  levels() {
    const now = performance.now();
    if (now - this.levelsAt < 12) return this.levelsCache;
    this.levelsAt = now;
    const prev = this.levelsCache;
    let bass = 0;
    let mid = 0;
    let high = 0;
    if (this.analyser && this.playing) {
      const f = this.freqData;
      this.analyser.getByteFrequencyData(f);
      const avg = (a, b) => {
        let sum = 0;
        for (let i = a; i < b; i++) sum += f[i];
        return sum / ((b - a) * 255);
      };
      bass = avg(1, 5);
      mid = avg(5, 40);
      high = avg(40, 110);
    }
    const level = bass * 0.5 + mid * 0.35 + high * 0.15;
    const smooth = (cur, next) => cur + (next - cur) * (next > cur ? 0.55 : 0.12);
    this.levelsCache = {
      level: smooth(prev.level, level),
      bass: smooth(prev.bass, bass),
      mid: smooth(prev.mid, mid),
      high: smooth(prev.high, high),
    };
    return this.levelsCache;
  }
}
